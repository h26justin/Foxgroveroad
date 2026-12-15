import { describe, expect, it } from 'vitest'
import { isAllowedPushEndpoint } from './push'

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/QGx',
    'https://api.push.apple.com/3/device/x',
    'https://db5p.notify.windows.com/w/?token=x',
    'https://FCM.googleapis.com/x',
    'https://fcm.googleapis.com:443/x',
  ])('allows %s', (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(true)
  })

  it.each([
    'http://fcm.googleapis.com/x', // not https
    'https://fcm.googleapis.com:8443/x', // odd port
    'https://user:pw@fcm.googleapis.com/x', // credentials
    'https://evil.example/x',
    'https://fcm.googleapis.com.evil.example/x', // suffix trick
    'https://evilpush.apple.com/x', // not a dot-boundary suffix
    'https://169.254.169.254/latest/meta-data',
    'not a url',
    '',
  ])('rejects %s', (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(false)
  })

  it('rejects absurdly long endpoints', () => {
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/' + 'a'.repeat(2100))).toBe(false)
  })
})
