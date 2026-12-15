import 'server-only'
import { z } from 'zod'
import { aiEnabled, fileBlock, runStructured } from '@/lib/ai/client'
import { getCurrentProfile } from '@/lib/auth'

/** Suggested issue categories (free text in the DB; this is the AI's vocabulary). */
export const ISSUE_CATEGORIES = [
  'plumbing',
  'electrical',
  'heating',
  'appliance',
  'structural',
  'furniture',
  'garden',
  'cleaning',
  'pests',
  'security',
  'other',
] as const

const TriageSchema = z.object({
  priority: z.enum(['low', 'normal', 'high', 'urgent']),
  category: z.enum(ISSUE_CATEGORIES),
  trade: z.string().nullable().describe('Tradesperson needed, e.g. "plumber", "electrician", or null if DIY/cleaner can fix'),
  summary: z.string().describe('One-line summary, under 90 characters'),
})

const SYSTEM = `You triage maintenance issues reported in a UK family house that hosts relatives as guests.
Priority:
- urgent: safety risk or active damage (gas smell, water leak, no heating in winter, exposed wiring, broken lock on an outside door)
- high: blocks using a room or key appliance before the next guest stay
- normal: should be fixed but the house is usable
- low: cosmetic or nice-to-have
Pick the single best category. Name the trade only if a professional is likely needed. The summary is a plain, neutral one-liner for a list view.`

export async function triageIssue(input: {
  description: string
  roomName?: string
  image?: { data: Buffer; mimeType: string }
}): Promise<
  | { ok: true; priority: 'low' | 'normal' | 'high' | 'urgent'; category: string; trade: string | null; summary: string }
  | { ok: false; reason: string }
> {
  if (!(await aiEnabled())) return { ok: false, reason: 'disabled' }
  const description = input.description.trim().slice(0, 4000)
  if (!description) return { ok: false, reason: 'Describe the issue first.' }

  const content: Parameters<typeof runStructured>[0]['content'] = []
  if (input.image) {
    const block = fileBlock(input.image)
    if (block && block.type === 'image') content.push(block)
  }
  content.push({
    type: 'text',
    text: `${input.roomName ? `Room: ${input.roomName}\n` : ''}Reported issue:\n${description}`,
  })

  const profile = await getCurrentProfile().catch(() => null)
  const res = await runStructured({
    feature: 'issue_triage',
    userId: profile?.id ?? null,
    schema: TriageSchema,
    system: SYSTEM,
    content,
    effort: 'low',
    maxTokens: 1024,
  })
  if (!res.ok) return res
  return {
    ok: true,
    priority: res.data.priority,
    category: res.data.category,
    trade: res.data.trade?.trim() || null,
    summary: res.data.summary.slice(0, 200),
  }
}
