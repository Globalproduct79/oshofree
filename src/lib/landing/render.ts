import { COPY } from '@/lib/copy'
import type { ShareTargets } from '@/lib/landing/share-targets'
import { landingCss, previewCss } from '@/lib/landing/styles'
import { tokens } from '@/lib/tokens'

// Plain template strings, not React: Next refuses react-dom/server inside a route handler.
// Every value that came from a person goes through esc(); the page carries no script at all.

export type LandingView = {
  // 'preview' is what a preview link (/o/preview) answers: nothing to show, nothing recorded.
  state: 'offer' | 'code' | 'shared' | 'ended' | 'error' | 'preview'
  code: string
  brand: string
  headline: string
  description: string
  imageUrl: string | null
  // An MP4 creative (a video or splash offer), played on the page; it takes the place of the image.
  videoUrl?: string | null
  color: string | null
  rewardLabel: string
  endsAtText: string
  redeemMethod: 'code' | 'link'
  claimCode?: string
  myUrl?: string
  shareTargets?: ShareTargets
  error?: string
  // The claim's OTP step: with a challenge id the Share section shows the code-entry form instead of
  // the details form, and the lead names the number the code went to.
  otpId?: string
  otpPhone?: string
  // The console's preview (Prompt 7): the same page with a line saying nothing is recorded, and every control inert.
  preview?: boolean
}

const L = COPY.landing
const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ENTITIES[c])
}

// The Lucide gift, as the Phoenix card shows it.
const GIFT =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M12 7v14"/><path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/>' +
  '<path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"/>' +
  '<rect x="3" y="7" width="18" height="4" rx="1"/></svg>'

function initials(brand: string) {
  const letters = brand.split(/\s+/).filter(Boolean).map((w) => w[0]).join('')
  return letters.slice(0, 2).toUpperCase() || '?'
}

// A video opens at its first frame (#t=0.1 makes Safari draw it) and plays with the browser's own controls: no script.
function art(v: LandingView) {
  if (v.videoUrl)
    return `<video class="art" src="${esc(v.videoUrl)}#t=0.1" controls playsinline preload="metadata" aria-label="${esc(L.video)}"></video>`
  if (v.imageUrl) return `<img class="art" src="${esc(v.imageUrl)}" alt="" width="480" height="270">`
  const color = v.color ?? tokens.tileColors[0]
  return `<div class="art tile" style="background:${esc(color)}" aria-hidden="true">${esc(initials(v.brand))}</div>`
}

const reward = (label: string) => `<p class="reward">${GIFT}${esc(label)}</p>`

// In a preview every control stays as it is drawn but does nothing.
const inert = (v: LandingView) => (v.preview ? ' disabled' : '')

function claim(v: LandingView) {
  if (v.state === 'code' && v.claimCode)
    return `<p class="code"><small>${esc(L.yourCode)}</small>${esc(v.claimCode)}</p>`
  const label = v.redeemMethod === 'code' ? L.showCode : L.openOffer
  return `<form method="post" action="/o/${esc(v.code)}/claim"><button class="btn primary"${inert(v)}>${esc(label)}</button></form>`
}

function detailsForm(v: LandingView) {
  return [
    `<p class="lead">${esc(L.shareLead)}</p>`,
    `<form method="post" action="/o/${esc(v.code)}/details">`,
    v.error ? `<p class="error" role="alert">${esc(v.error)}</p>` : '',
    `<label for="name">${esc(L.nameLabel)}</label>`,
    `<input id="name" name="name" autocomplete="name" maxlength="80" required${inert(v)}>`,
    `<label for="phone">${esc(L.phoneLabel)}</label>`,
    `<input id="phone" name="phone" type="tel" autocomplete="tel" maxlength="20" required${inert(v)}>`,
    `<button class="btn secondary"${inert(v)}>${esc(L.getLink)}</button></form>`,
  ].join('')
}

// The code-entry step: the details form's shape, posting the challenge id and the code to /verify.
function otpForm(v: LandingView) {
  return [
    `<p class="lead">${esc(L.otpLead(v.otpPhone ?? ''))}</p>`,
    `<form method="post" action="/o/${esc(v.code)}/verify">`,
    v.error ? `<p class="error" role="alert">${esc(v.error)}</p>` : '',
    `<input type="hidden" name="challenge" value="${esc(v.otpId ?? '')}">`,
    `<label for="otp">${esc(L.otpLabel)}</label>`,
    `<input id="otp" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required${inert(v)}>`,
    `<button class="btn secondary"${inert(v)}>${esc(L.otpVerify)}</button></form>`,
  ].join('')
}

function yourLink(url: string, t: ShareTargets, preview?: boolean) {
  const button = (href: string, label: string) =>
    preview
      ? `<a class="btn secondary" aria-disabled="true">${esc(label)}</a>`
      : `<a class="btn secondary" href="${esc(href)}">${esc(label)}</a>`
  return [
    `<h3>${esc(L.yourLink)}</h3>`,
    `<div class="stack">${button(t.whatsapp, L.whatsapp)}${button(t.sms, L.sms)}${button(t.x, L.x)}</div>`,
    `<label for="mylink">${esc(L.copyLabel)}</label>`,
    `<input id="mylink" readonly value="${esc(url)}">`,
  ].join('')
}

function share(v: LandingView) {
  const mine =
    v.state === 'shared' && v.myUrl && v.shareTargets
      ? yourLink(v.myUrl, v.shareTargets, v.preview)
      : v.otpId
        ? otpForm(v)
        : detailsForm(v)
  return `<section><h2>${esc(L.shareTitle)}</h2>${reward(v.rewardLabel)}${mine}</section>`
}

function offer(v: LandingView) {
  return [
    art(v),
    `<p class="brand">${esc(v.brand)}</p>`,
    `<h1>${esc(v.headline)}</h1>`,
    `<p class="desc">${esc(v.description)}</p>`,
    reward(v.rewardLabel),
    `<p class="ends">${esc(L.ends(v.endsAtText))}</p>`,
    claim(v),
    share(v),
  ].join('')
}

const STATUS: Partial<Record<LandingView['state'], string>> = { ended: L.ended, error: L.error, preview: L.previewOnly }

function status(v: LandingView, said: string) {
  const brand = v.brand ? `<p class="brand">${esc(v.brand)}</p>` : ''
  return `<div class="status">${brand}<p>${esc(said)}</p></div>`
}

function title(v: LandingView) {
  const said = STATUS[v.state]
  if (said === undefined) return L.title(v.brand, v.headline)
  return v.brand ? L.title(v.brand, said) : said
}

function page(v: LandingView, body: string): string {
  const note = v.preview ? `<p class="pv" role="note">${esc(L.preview)}</p>` : ''
  return (
    '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">' +
    `<title>${esc(title(v))}</title><style>${landingCss}${v.preview ? previewCss : ''}</style></head>` +
    `<body><main>${note}${body}</main></body></html>`
  )
}

export function renderLanding(v: LandingView): string {
  const said = STATUS[v.state]
  return page(v, said === undefined ? offer(v) : status(v, said))
}

// The page's Share and earn section on its own, as the sharer has it once they leave their number: the console
// preview's Share tab (Prompt 7), which would otherwise open on the offer above it.
export function renderShareSheet(v: LandingView): string {
  return page(v, share(v))
}
