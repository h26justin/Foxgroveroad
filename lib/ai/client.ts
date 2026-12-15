import 'server-only'
import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import type { z } from 'zod'
import { getFeatureFlags } from '@/lib/feature-flags'
import { createAdminClient } from '@/lib/supabase/admin'
import { isMissingSchemaError } from '@/lib/types/new-tables'

/**
 * Shared Claude API plumbing for every AI feature (Stream E).
 *
 *  - getAnthropic()   → singleton client, or null when ANTHROPIC_API_KEY is unset.
 *  - aiEnabled()      → key set AND the `ai_assist` feature flag not disabled.
 *  - logUsage()       → best-effort insert into `ai_usage` (tolerates the table
 *                       not existing yet — migration 11 may not be applied).
 *  - checkRateLimit() → per-user hourly cap from ai_usage (in-memory fallback).
 *  - describeAiError()→ maps typed SDK errors to a short user-facing reason.
 */

/** Default model for everything except the turnover planner. */
export const AI_MODEL = 'claude-opus-5-5'
/** Long-horizon planning model (turnover planner only). */
export const AI_PLANNER_MODEL = 'claude-fable-5-2'
/** Server-side refusal fallback beta (re-runs a declined request on another model). */
export const AI_FALLBACK_BETA = 'server-side-fallback-2026-07-01'

let client: Anthropic | null | undefined

export function getAnthropic(): Anthropic | null {
  if (client !== undefined) return client
  client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null
  return client
}

/** Synchronous check: is an API key configured at all? */
export function aiConfigured(): boolean {
  return !!process.env.ANTHROPIC_API_KEY
}

/**
 * True when AI features should be shown: key present and `ai_assist` flag
 * not off. Async because the flag lives in the database.
 */
export async function aiEnabled(): Promise<boolean> {
  if (!process.env.ANTHROPIC_API_KEY) return false
  try {
    const flags = await getFeatureFlags()
    return flags['ai_assist'] !== false
  } catch {
    return true
  }
}

export type AiUsage = {
  input_tokens?: number | null
  output_tokens?: number | null
  cache_read_input_tokens?: number | null
  cache_creation_input_tokens?: number | null
}

/**
 * Record token usage. Never throws. Cached/created-cache input tokens are
 * folded into input_tokens so the table reflects total prompt size.
 */
export async function logUsage(
  feature: string,
  model: string,
  usage: AiUsage | null | undefined,
  userId: string | null,
): Promise<void> {
  try {
    const admin = createAdminClient()
    const input =
      (usage?.input_tokens ?? 0) +
      (usage?.cache_read_input_tokens ?? 0) +
      (usage?.cache_creation_input_tokens ?? 0)
    // ai_usage isn't in the generated types until migration 11 is applied.
    const untyped = admin as unknown as {
      from: (t: 'ai_usage') => {
        insert: (row: Record<string, unknown>) => PromiseLike<{ error: { code: string; message: string } | null }>
      }
    }
    const { error } = await untyped.from('ai_usage').insert({
      user_id: userId,
      feature,
      model,
      input_tokens: input,
      output_tokens: usage?.output_tokens ?? 0,
    })
    if (error && !['42P01', 'PGRST205'].includes(error.code)) {
      console.warn('[ai] usage log failed:', error.message)
    }
  } catch (err) {
    console.warn('[ai] usage log threw:', err instanceof Error ? err.message : err)
  }
}

// ─── Rate limit ──────────────────────────────────────────────────────────────
// Counts the user's ai_usage rows in the last hour (service role), so the cap
// holds across server instances. If ai_usage isn't there yet (migration 11
// not applied) or the count fails, falls back to an in-memory sliding window
// per instance — enough to stop runaway loops.

const RATE_LIMIT_PER_HOUR = 30
const calls = new Map<string, number[]>()

function checkMemoryRateLimit(userId: string, limit: number): boolean {
  const now = Date.now()
  const cutoff = now - 60 * 60 * 1000
  const recent = (calls.get(userId) ?? []).filter((t) => t > cutoff)
  if (recent.length >= limit) {
    calls.set(userId, recent)
    return false
  }
  recent.push(now)
  calls.set(userId, recent)
  return true
}

/** Returns true if the user is under the hourly cap. */
export async function checkRateLimit(userId: string, limit = RATE_LIMIT_PER_HOUR): Promise<boolean> {
  try {
    const admin = createAdminClient()
    // ai_usage isn't in the generated types until migration 11 is applied.
    const untyped = admin as unknown as {
      from: (t: 'ai_usage') => {
        select: (
          cols: string,
          opts: { count: 'exact'; head: true },
        ) => {
          eq: (
            col: string,
            val: string,
          ) => {
            gte: (
              col: string,
              val: string,
            ) => PromiseLike<{ count: number | null; error: { code?: string; message: string } | null }>
          }
        }
      }
    }
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()
    const { count, error } = await untyped
      .from('ai_usage')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .gte('created_at', since)
    if (!error && count !== null) return count < limit
    if (error && !isMissingSchemaError(error)) {
      console.warn('[ai] rate-limit count failed:', error.message)
    }
  } catch (err) {
    console.warn('[ai] rate-limit count threw:', err instanceof Error ? err.message : err)
  }
  return checkMemoryRateLimit(userId, limit)
}

/** Short, user-safe reason for a failed call. Uses typed SDK errors. */
export function describeAiError(err: unknown): string {
  if (err instanceof Anthropic.RateLimitError) return 'The AI service is busy — try again in a minute.'
  if (err instanceof Anthropic.AuthenticationError) return 'AI is not configured correctly (API key rejected).'
  if (err instanceof Anthropic.PermissionDeniedError) return 'AI is not available for this account.'
  if (err instanceof Anthropic.BadRequestError) return 'The AI request was rejected (input may be too large or unsupported).'
  if (err instanceof Anthropic.APIConnectionError) return 'Could not reach the AI service.'
  if (err instanceof Anthropic.InternalServerError) return 'The AI service had a problem — try again shortly.'
  if (err instanceof Anthropic.APIError) return `AI request failed (${err.status ?? 'unknown'}).`
  return 'AI request failed.'
}

/** Mime types Claude accepts as image blocks. */
export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'] as const
export type ImageMime = (typeof IMAGE_MIME_TYPES)[number]

export function isImageMime(m: string): m is ImageMime {
  return (IMAGE_MIME_TYPES as readonly string[]).includes(m)
}

/** Build an image or PDF content block from raw bytes, or null if unsupported. */
export function fileBlock(file: {
  data: Buffer
  mimeType: string
}): Anthropic.Beta.BetaImageBlockParam | Anthropic.Beta.BetaRequestDocumentBlock | null {
  const data = file.data.toString('base64')
  const mime = file.mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.mimeType.toLowerCase()
  if (isImageMime(mime)) {
    return { type: 'image', source: { type: 'base64', media_type: mime, data } }
  }
  if (mime === 'application/pdf') {
    return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
  }
  return null
}

/** Explain a non-success stop_reason, or null when the output is usable. */
export function stopReasonProblem(stopReason: string | null | undefined): string | null {
  if (stopReason === 'refusal') return 'The AI declined this request.'
  if (stopReason === 'max_tokens') return 'The AI response was cut short — try again with less input.'
  return null
}

// ─── Structured-output runner ────────────────────────────────────────────────

export type AiResult<T> = { ok: true; data: T } | { ok: false; reason: string }

/**
 * One structured-output call, shared by every feature. Handles: disabled
 * (no key), per-user rate limit, server-side refusal fallback (beta), stop
 * reasons (refusal / max_tokens), schema validation, usage logging and typed
 * SDK errors. Never throws.
 *
 * `stream: true` uses messages.stream() + finalMessage() for long runs (the
 * planner) so the HTTP request isn't subject to non-streaming timeouts.
 */
export async function runStructured<S extends z.ZodType>(opts: {
  feature: string
  userId: string | null
  schema: S
  system: string | Anthropic.Beta.BetaTextBlockParam[]
  content: string | Anthropic.Beta.BetaContentBlockParam[]
  effort: 'low' | 'medium' | 'high'
  model?: string
  maxTokens?: number
  stream?: boolean
  /** Skip the per-user limit (cron jobs). */
  skipRateLimit?: boolean
}): Promise<AiResult<z.infer<S>>> {
  const anthropic = getAnthropic()
  if (!anthropic) return { ok: false, reason: 'disabled' }
  if (opts.userId && !opts.skipRateLimit && !(await checkRateLimit(opts.userId))) {
    return { ok: false, reason: 'You have hit the hourly AI limit — try again later.' }
  }

  const model = opts.model ?? AI_MODEL
  // Strip the SDK's auto-parse hook: we validate ourselves AFTER checking
  // stop_reason, so a truncated/refused response never throws a parse error.
  const { parse: _parse, ...format } = betaZodOutputFormat(opts.schema)
  void _parse
  const params = {
    model,
    max_tokens: opts.maxTokens ?? 4096,
    betas: [AI_FALLBACK_BETA],
    fallbacks: 'default' as const,
    system: opts.system,
    output_config: { effort: opts.effort, format },
    messages: [{ role: 'user' as const, content: opts.content }],
  }

  try {
    const message = opts.stream
      ? await anthropic.beta.messages.stream(params).finalMessage()
      : await anthropic.beta.messages.create(params)

    await logUsage(opts.feature, message.model ?? model, message.usage, opts.userId)

    const problem = stopReasonProblem(message.stop_reason)
    if (problem) return { ok: false, reason: problem }

    const text = message.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch {
      return { ok: false, reason: 'The AI returned an unreadable answer.' }
    }
    const parsed = opts.schema.safeParse(json)
    if (!parsed.success) return { ok: false, reason: 'The AI returned an unexpected answer.' }
    return { ok: true, data: parsed.data }
  } catch (err) {
    console.warn(`[ai] ${opts.feature} failed:`, err instanceof Error ? err.message : err)
    return { ok: false, reason: describeAiError(err) }
  }
}
