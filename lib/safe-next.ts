/**
 * Only same-origin relative paths are honoured for the post-login
 * redirect, so `next` can't be used as an open-redirect gadget.
 * Rejects protocol-relative ("//evil.com"), backslash tricks ("/\\evil.com"
 * — browsers treat \\ as /), control characters, and anything that
 * resolves to a different origin.
 */
export function safeNextPath(raw: FormDataEntryValue | null): string {
  if (typeof raw !== 'string' || !raw) return '/'
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/'
  if (raw.includes('\\') || /[\u0000-\u001f\u007f]/.test(raw)) return '/'
  try {
    const base = 'http://x.invalid'
    const url = new URL(raw, base)
    if (url.origin !== base) return '/'
    return url.pathname + url.search + url.hash
  } catch {
    return '/'
  }
}
