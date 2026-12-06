import { COPY } from '@/lib/copy'
import { leaveDetails } from '@/lib/link-events'
import { ended, html, landingRoute, liveLink } from '@/lib/landing/respond'
import { viaLinks, viewFor } from '@/lib/landing/view'
import { visitor } from '@/lib/landing/visitor'
import { linkUrl } from '@/lib/links'
import { verifyChallenge } from '@/lib/otp'

const L = COPY.landing

// Share and earn, step two: the code comes back. Right, and only then, the verified name and number
// become the Consumer and their own link, exactly as /details once did in one step. Wrong, the form
// asks again (five tries); expired, spent or locked, the offer page starts the flow over.
export const POST = landingRoute(async (req, code) => {
  const { link, brand } = await liveLink(code)
  if (!link) return ended(brand)
  const form = await req.formData().catch(() => null)
  const field = (name: string) => {
    const value = form?.get(name)
    return typeof value === 'string' ? value : ''
  }
  const id = field('challenge')
  const tried = await verifyChallenge(id, field('code').trim())
  if (!tried.ok) {
    if (tried.error === 'WRONG_CODE')
      return html(viewFor(link, 'offer', { otpId: id, otpPhone: tried.phone, error: L.otpWrong }))
    const said = tried.error === 'LOCKED' ? L.otpLocked : L.otpExpired
    return html(viewFor(link, 'offer', { error: said }))
  }
  // A challenge minted on another offer's page does not carry into this one.
  if (tried.offerCode !== code) return html(viewFor(link, 'offer', { error: L.otpExpired }))
  const v = visitor(req)
  const mine = await leaveDetails(link.id, link.campaign.country, tried.phone, tried.name, v)
  const shared = viewFor(link, 'shared', { myUrl: linkUrl(mine.code), shareTargets: viaLinks(mine.code) })
  return html(shared, 200, v.setCookie)
})
