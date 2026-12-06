import { normalisePhone } from '@/lib/consumers'
import { COPY } from '@/lib/copy'
import { ended, html, landingRoute, liveLink } from '@/lib/landing/respond'
import { phoneError, viewFor } from '@/lib/landing/view'
import { createChallenge } from '@/lib/otp'

// Share and earn, step one: the friend leaves a name and number, and a 6-digit code goes to that
// number (OshoFree owns the OTP, decided 6 Dec 2026). No Consumer row and no link yet: those are
// /verify's, once the code comes back right. Asking again inside a minute is refused, so a double
// tap cannot stream SMS at one phone.
export const POST = landingRoute(async (req, code) => {
  const { link, brand } = await liveLink(code)
  if (!link) return ended(brand)
  const form = await req.formData().catch(() => null)
  const field = (name: string) => {
    const value = form?.get(name)
    return typeof value === 'string' ? value : ''
  }
  const country = link.campaign.country
  const phone = normalisePhone(field('phone'), country)
  if (!phone) return html(viewFor(link, 'offer', { error: phoneError(country) }))
  const name = field('name').trim().slice(0, 80)
  if (!name) return html(viewFor(link, 'offer', { error: 'Please enter your name.' }))
  const sent = await createChallenge(phone, name, code)
  if (!sent.ok) return html(viewFor(link, 'offer', { error: COPY.landing.otpThrottled }))
  return html(viewFor(link, 'offer', { otpId: sent.id, otpPhone: phone }))
})
