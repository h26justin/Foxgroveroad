'use server'

import { createClient } from '@/lib/supabase/server'
import { requireRole, APPROVED_ROLES } from '@/lib/auth'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/supabase/admin'
import type { AttachmentKind } from '@/lib/attachments'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// 'task_completion' and 'expense' arrive with db/11_improvements.sql; until
// then the table CHECK constraint rejects them and the insert fails cleanly.
const VALID_KINDS: readonly string[] = [
  'issue',
  'prearrival_check',
  'booking',
  'damage',
  'general',
  'room',
  'oneshot_task',
  'task_completion',
  'expense',
]

type SniffedType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/heic'
  | 'image/gif'
  | 'application/pdf'

const EXT_FOR: Record<SniffedType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/gif': 'gif',
  'application/pdf': 'pdf',
}

/**
 * Identify a file from its leading bytes. The browser-supplied MIME type
 * and filename are attacker-controlled; the magic bytes are what a viewer
 * will actually interpret, so they decide what we store and serve.
 */
function sniffType(b: Uint8Array): SniffedType | null {
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...b.subarray(start, end))
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return 'image/webp'
  }
  if (b.length >= 6 && (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a')) {
    return 'image/gif'
  }
  if (b.length >= 5 && ascii(0, 5) === '%PDF-') return 'application/pdf'
  // ISO-BMFF: [size:4]['ftyp'][major brand:4]
  if (b.length >= 12 && ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12)
    if (
      ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(
        brand,
      )
    ) {
      return 'image/heic'
    }
  }
  return null
}

/**
 * Remove a storage object with the service-role client. Only call this
 * after the caller's permission over `path` has been established (the
 * caller just uploaded it, or an RLS-gated row delete returned it).
 * Best-effort: failures are logged, not thrown.
 */
async function removeStorageObject(path: string): Promise<void> {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.storage
      .from('attachments')
      .remove([path])
    if (error) {
      console.error('[attachments] storage remove failed:', path, error.message)
    } else if (!data || data.length === 0) {
      console.error('[attachments] storage remove removed nothing:', path)
    }
  } catch (err) {
    console.error(
      '[attachments] storage remove threw:',
      path,
      err instanceof Error ? err.message : err,
    )
  }
}

/**
 * Upload an attachment via FormData.
 *
 * Form fields expected:
 *   file       — the File (single)
 *   kind       — AttachmentKind
 *   entity_id  — uuid of the parent entity
 *   caption    — optional one-liner (max 500 chars)
 *
 * Returns { ok, attachment_id } or { error }.
 *
 * Note: image downscale + EXIF rotation normalisation happens
 * client-side in the upload component before this action is called.
 * Server still enforces the 10MB hard limit.
 */
export async function uploadAttachment(
  formData: FormData
): Promise<{ ok?: true; attachment_id?: string; error?: string }> {
  const profile = await requireRole(APPROVED_ROLES)
  const supabase = await createClient()

  const file = formData.get('file')
  const kind = String(formData.get('kind') ?? '') as AttachmentKind
  const entityId = String(formData.get('entity_id') ?? '')
  const caption = String(formData.get('caption') ?? '').trim() || null

  if (!(file instanceof File)) return { error: 'Missing file' }
  if (!entityId) return { error: 'Missing entity_id' }
  // entity_id becomes part of the storage path — must be a plain UUID so
  // it can't smuggle '../' or other path segments.
  if (!UUID_RE.test(entityId)) return { error: 'Invalid entity_id' }
  if (!VALID_KINDS.includes(kind)) return { error: 'Invalid kind' }

  // Server-side size guard (matches table CHECK constraint)
  if (file.size > 10 * 1024 * 1024) {
    return { error: 'File is larger than 10MB. Try a smaller photo.' }
  }
  if (file.size === 0) return { error: 'File is empty' }

  // The declared MIME type (and filename) are client-controlled and often
  // wrong or empty (e.g. HEIC from some browsers), so the decision is made
  // purely on the content: the magic bytes must identify one of the
  // allowed types (JPG, PNG, WEBP, HEIC, GIF, PDF). Anything else — e.g.
  // text/html renamed to .jpg — is rejected so it can't be served back
  // from storage as HTML (XSS).
  const mime = (file.type || '').toLowerCase()
  const bytes = new Uint8Array(await file.arrayBuffer())
  const sniffed = sniffType(bytes.subarray(0, 32))
  if (!sniffed) {
    return {
      error: 'That file does not look like a valid JPG, PNG, WEBP, HEIC, GIF, or PDF.',
    }
  }
  // HEIF and HEIC share magic bytes; keep the client's more specific label
  // only in that one case. Otherwise the sniffed type is authoritative.
  const storedMime =
    sniffed === 'image/heic' && mime === 'image/heif' ? mime : sniffed

  // Build the storage path — extension derived from the sniffed type,
  // never from the client-supplied filename.
  const filename = `${crypto.randomUUID()}.${EXT_FOR[sniffed]}`
  const storagePath = `${kind}/${entityId}/${filename}`

  // Upload to Storage — content type is the sniffed one.
  const { error: storageErr } = await supabase.storage
    .from('attachments')
    .upload(storagePath, bytes, {
      contentType: storedMime,
      upsert: false,
    })

  if (storageErr) {
    return { error: `Upload failed: ${storageErr.message}` }
  }

  // Insert the metadata row
  const { data: row, error: rowErr } = await supabase
    .from('attachments')
    .insert({
      created_by: profile.id,
      storage_path: storagePath,
      mime_type: storedMime,
      size_bytes: file.size,
      kind: kind as AttachmentKind,
      entity_id: entityId,
      caption,
    })
    .select('id')
    .single()

  if (rowErr || !row) {
    // Roll back the storage upload — orphaned files cost money. Use the
    // service-role client: the storage SELECT/DELETE policy only matches
    // objects that have an attachments row, and the row insert just failed,
    // so a remove as the user would silently do nothing.
    await removeStorageObject(storagePath)
    return { error: rowErr?.message ?? 'Failed to record attachment' }
  }

  // Best-effort revalidation of pages likely to show this attachment
  revalidatePath('/house')
  revalidatePath('/housekeeping')

  return { ok: true, attachment_id: row.id }
}

/**
 * Delete an attachment by id. RLS gates this — uploader or admin only.
 * Removes both the storage object and the metadata row.
 */
export async function deleteAttachment(
  attachmentId: string
): Promise<{ ok?: true; error?: string }> {
  await requireRole(APPROVED_ROLES)
  const supabase = await createClient()

  if (!attachmentId || !UUID_RE.test(attachmentId)) {
    return { error: 'Missing attachment id' }
  }

  // Delete the metadata row FIRST, under RLS (uploader or admin only),
  // and read back what was actually deleted. Only if the DB agreed that
  // this user may delete the row do we touch the storage object —
  // otherwise a user could remove someone else's file even though the
  // row delete was refused.
  const { data: deleted, error: delErr } = await supabase
    .from('attachments')
    .delete()
    .eq('id', attachmentId)
    .select('storage_path')

  if (delErr) return { error: delErr.message }
  const row = deleted?.[0]
  if (!row) return { error: 'Attachment not found or not yours to delete' }

  // Best-effort storage cleanup; an orphaned object is preferable to a
  // dangling row pointing at nothing. The row is gone now, so the storage
  // RLS policy (object visible only while a matching row exists) would hide
  // the object from this user — remove it with the service-role client.
  // Permission was already proven by the RLS-gated row delete above.
  await removeStorageObject(row.storage_path)

  revalidatePath('/house')
  revalidatePath('/housekeeping')

  return { ok: true }
}
