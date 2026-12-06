import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { db } from '@/lib/db'
import { smsProvider } from '@/lib/sms'

// The claim's OTP step (OshoFree owns the verification, decided 6 Dec 2026): a 6-digit code goes to the
// number the visitor left, and only a verified challenge lets the claim continue, so no unverified number
// ever becomes a Consumer. Only the code's SHA-256 is stored. A challenge takes 5 tries in 10 minutes;
// a second code for the same number waits a minute.

const CODE_DIGITS = 6
const EXPIRY_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 5
const RESEND_WAIT_MS = 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
// SMS pumping guards: one number gets at most this many codes a day, and the whole platform this
// many (OTP_DAILY_CAP overrides), so a pump against numbers an attacker collects on cannot run up
// the SMS bill unbounded. The platform cap is a cost circuit-breaker, deliberately hard: hitting it
// means an attack or a day worth an operator's look, and the operator raises OTP_DAILY_CAP. The
// check is approximate — only the phone, not the platform, is under the advisory lock, so racing
// sends for different numbers can overshoot the cap by at most the momentary concurrency, which a
// cost breaker tolerates; serialising every send on one global lock would cost more than it saves.
// An unparsable OTP_DAILY_CAP falls back to the default instead of (as `today >= NaN` would)
// silently switching the breaker off.
const MAX_PER_PHONE_PER_DAY = 8
const capEnv = Number(process.env.OTP_DAILY_CAP)
const GLOBAL_DAILY_CAP = Number.isFinite(capEnv) && capEnv > 0 ? capEnv : 10_000

export type CreateChallenge = { ok: true; id: string } | { ok: false; error: 'THROTTLED' }
export type VerifyChallenge =
  | { ok: true; phone: string; name: string; offerCode: string }
  // WRONG_CODE leaves the challenge open (attempts counted) and carries the phone so the form can
  // re-render its lead; the rest mean start over.
  | { ok: false; error: 'WRONG_CODE'; phone: string }
  | { ok: false; error: 'EXPIRED' | 'LOCKED' | 'NOT_FOUND' }

const hash = (code: string) => createHash('sha256').update(code).digest('hex')

// Equal time whatever differs: both sides are fixed-length sha256 hex.
function sameCode(codeHash: string, candidate: string): boolean {
  return timingSafeEqual(Buffer.from(codeHash, 'hex'), Buffer.from(hash(candidate), 'hex'))
}

// A code with CODE_DIGITS digits, left-padded: '042817' is as likely as '942817'.
// OTP_TEST_CODE pins it for the e2e browser, which cannot read the server's log; production ignores it.
function newCode(): string {
  const fixed = process.env.OTP_TEST_CODE
  if (fixed && process.env.NODE_ENV !== 'production') return fixed
  return String(randomInt(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, '0')
}

// Makes the challenge and sends its code. Refused while a challenge for the same number is under a
// minute old, past the number's daily allowance, or past the platform's daily cap (all THROTTLED), so
// neither a double tap nor an SMS-pumping script can stream sends. The checks and the insert run
// under a per-phone advisory lock (the rewards ledger's pattern), so racing requests cannot slip
// between the check and the write.
export async function createChallenge(
  phone: string,
  name: string,
  offerCode: string,
  now = new Date(),
): Promise<CreateChallenge> {
  const code = newCode()
  const made = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`otp:${phone}`}))`
    const dayAgo = new Date(now.getTime() - DAY_MS)
    const [recent, forPhone, today] = await Promise.all([
      tx.otpChallenge.findFirst({
        where: { phone, createdAt: { gt: new Date(now.getTime() - RESEND_WAIT_MS) } },
        select: { id: true },
      }),
      tx.otpChallenge.count({ where: { phone, createdAt: { gt: dayAgo } } }),
      tx.otpChallenge.count({ where: { createdAt: { gt: dayAgo } } }),
    ])
    if (recent || forPhone >= MAX_PER_PHONE_PER_DAY || today >= GLOBAL_DAILY_CAP) return null
    return tx.otpChallenge.create({
      data: { phone, name, codeHash: hash(code), offerCode, expiresAt: new Date(now.getTime() + EXPIRY_MS) },
    })
  })
  if (!made) return { ok: false, error: 'THROTTLED' }
  await smsProvider().send(phone, `Your OshoFree code is ${code}`)
  return { ok: true, id: made.id }
}

// Judges one try. The attempt is counted atomically before the code is compared, so five wrong
// guesses lock the challenge even when they race; expiry and a spent (verified) challenge refuse
// without burning an attempt's slot on a row that no longer takes one.
export async function verifyChallenge(id: string, code: string, now = new Date()): Promise<VerifyChallenge> {
  const taken = await db.otpChallenge.updateMany({
    where: { id, verifiedAt: null, expiresAt: { gt: now }, attempts: { lt: MAX_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  })
  if (taken.count === 0) {
    const row = await db.otpChallenge.findUnique({ where: { id } })
    if (!row) return { ok: false, error: 'NOT_FOUND' }
    if (row.verifiedAt || row.expiresAt <= now) return { ok: false, error: 'EXPIRED' }
    return { ok: false, error: 'LOCKED' }
  }
  const row = await db.otpChallenge.findUniqueOrThrow({ where: { id } })
  if (!sameCode(row.codeHash, code)) {
    if (row.attempts >= MAX_ATTEMPTS) return { ok: false, error: 'LOCKED' }
    return { ok: false, error: 'WRONG_CODE', phone: row.phone }
  }
  await db.otpChallenge.update({ where: { id }, data: { verifiedAt: now } })
  return { ok: true, phone: row.phone, name: row.name, offerCode: row.offerCode }
}
