import { describe, expect, it } from 'vitest'
import { safeNextPath } from './safe-next'

describe('safeNextPath', () => {
  it('keeps same-origin relative paths with query and hash', () => {
    expect(safeNextPath('/house')).toBe('/house')
    expect(safeNextPath('/house?request=abc&start=2026-05-01#x')).toBe(
      '/house?request=abc&start=2026-05-01#x',
    )
  })

  it('falls back to / for missing or non-string input', () => {
    expect(safeNextPath(null)).toBe('/')
    expect(safeNextPath('')).toBe('/')
  })

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    'javascript:alert(1)',
    'house',
    '/foo\nbar',
    '/foo\u0000',
  ])('rejects %j', (raw) => {
    expect(safeNextPath(raw)).toBe('/')
  })

  it('normalises dot segments without leaving the origin', () => {
    expect(safeNextPath('/a/../b')).toBe('/b')
  })
})
