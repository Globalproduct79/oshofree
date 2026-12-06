import { describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { createChallenge, verifyChallenge } from '@/lib/otp'

const PHONE = '+2348031234567'

// The log provider prints the code; the tests read it off the spy instead of the SMS.
async function sentChallenge(offerCode = 'abc123', now = new Date()) {
  const info = vi.spyOn(console, 'info').mockImplementation(() => {})
  try {
    const made = await createChallenge(PHONE, 'Ada', offerCode, now)
    if (!made.ok) throw new Error('challenge refused')
    const said = info.mock.calls.map((c) => String(c[0])).join('\n')
    const code = said.match(/\b(\d{6})\b/)?.[1]
    if (!code) throw new Error('no code logged')
    return { id: made.id, code }
  } finally {
    info.mockRestore()
  }
}

describe('otp', () => {
  it('creates a challenge, sends a 6-digit code, and stores only its hash', async () => {
    const { id, code } = await sentChallenge()
    const row = await db.otpChallenge.findUniqueOrThrow({ where: { id } })
    expect(code).toMatch(/^\d{6}$/)
    expect(row.codeHash).not.toContain(code)
    expect(row.verifiedAt).toBeNull()
    expect(row.phone).toBe(PHONE)
  })

  it('verifies the right code and hands back the stored name, phone and offer', async () => {
    const { id, code } = await sentChallenge('zx9')
    const got = await verifyChallenge(id, code)
    expect(got).toEqual({ ok: true, phone: PHONE, name: 'Ada', offerCode: 'zx9' })
    const row = await db.otpChallenge.findUniqueOrThrow({ where: { id } })
    expect(row.verifiedAt).not.toBeNull()
  })

  it('counts a wrong code and still takes the right one after', async () => {
    const { id, code } = await sentChallenge()
    const wrong = await verifyChallenge(id, '000000' === code ? '111111' : '000000')
    expect(wrong).toMatchObject({ ok: false, error: 'WRONG_CODE', phone: PHONE })
    expect((await db.otpChallenge.findUniqueOrThrow({ where: { id } })).attempts).toBe(1)
    expect((await verifyChallenge(id, code)).ok).toBe(true)
  })

  it('locks after five wrong tries, even with the right code', async () => {
    const { id, code } = await sentChallenge()
    const wrong = '000000' === code ? '111111' : '000000'
    for (let i = 0; i < 4; i++) expect((await verifyChallenge(id, wrong)) as object).toMatchObject({ error: 'WRONG_CODE' })
    expect(await verifyChallenge(id, wrong)).toEqual({ ok: false, error: 'LOCKED' })
    expect(await verifyChallenge(id, code)).toEqual({ ok: false, error: 'LOCKED' })
  })

  it('refuses an expired challenge and a spent one', async () => {
    const now = new Date()
    const { id, code } = await sentChallenge('abc123', now)
    const later = new Date(now.getTime() + 11 * 60 * 1000)
    expect(await verifyChallenge(id, code, later)).toEqual({ ok: false, error: 'EXPIRED' })
    const again = await sentChallenge('abc123', later)
    expect((await verifyChallenge(again.id, again.code, later)).ok).toBe(true)
    expect(await verifyChallenge(again.id, again.code, later)).toEqual({ ok: false, error: 'EXPIRED' })
  })

  it('refuses a second code for the same number inside a minute, then allows it', async () => {
    const now = new Date()
    await sentChallenge('abc123', now)
    expect(await createChallenge(PHONE, 'Ada', 'abc123', new Date(now.getTime() + 30_000))).toEqual({
      ok: false,
      error: 'THROTTLED',
    })
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    try {
      const later = await createChallenge(PHONE, 'Ada', 'abc123', new Date(now.getTime() + 61_000))
      expect(later.ok).toBe(true)
    } finally {
      info.mockRestore()
    }
  })

  it('answers NOT_FOUND for a challenge that never existed', async () => {
    expect(await verifyChallenge('no-such-id', '123456')).toEqual({ ok: false, error: 'NOT_FOUND' })
  })
})
