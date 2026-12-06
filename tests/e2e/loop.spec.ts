import { expect, test } from '@playwright/test'
import { COPY } from '@/lib/copy'
import { ACTIVITY, SHARERS } from '@/lib/copy-activity'
import { API_COPY } from '@/lib/copy-api'
import { STATUS_LABEL } from '@/lib/copy-components'
import { HOME } from '@/lib/copy-home'
import { NOTIFY } from '@/lib/copy-notifications'
import { CAMPAIGN_COPY } from '@/lib/copy-report'
import { REVIEW } from '@/lib/copy-review'
import { REWARDS_LEDGER } from '@/lib/copy-rewards-ledger'
import { SHELL } from '@/lib/copy-shell'
import {
  ADMIN, approveCampaign, box, CAMPAIGN_PAGE, dollars, expectToast, metricValue, signIn, submitCampaign, type NewCampaign,
} from './helpers'

// The loop you can show: a brand signs up, Global approves it and its offer, a Phoenix user finds the offer on
// the wall (retrieved through GET /api/v1/offers, an impression), opens it, takes a claim code and shares it; a
// friend opens the shared link, claims and gets a link of their own, which opens for the next friend; and the
// brand's campaign page counts every step and lists each one in Recent activity; the Sharing page opens the
// sharer's row to the chain, and Global's held reward links to its line. A link offer's button (a seeded Kenyan
// offer) sends the Phoenix user through its landing page to the brand and counts as a click on its campaign.
// Runs against the seeded oshofree_test database (npm run test:e2e).

const BRAND = { name: 'Nkem Brand', email: 'new@brand.demo', password: 'password123' }
const WORKSPACE = 'Brand Demo'
const OFFER: NewCampaign = {
  name: 'E2E offer',
  headline: 'E2E: buy one get one',
  description: 'Show the code at the till.',
  budgetUsd: 100,
}
const SHARE_URL = /^http:\/\/localhost:3101\/o\/[0-9A-Z]{8}$/
const L = COPY.landing
const S = CAMPAIGN_COPY.sharingBox
const KEY = process.env.DEMO_CHANNEL_KEY ?? 'phx_dev_oshofree'
// Pesa Link's live link offer in Kenya (prisma/seed/campaigns.ts), and its owner.
const PESA = { headline: 'KSh 50 cashback on first airtime top-up', brandUrl: 'https://pesalink.example/' }
const WANJIRU = 'wanjiru@pesalink.demo'

test('the loop: sign up, approve, share from the wall, claim, and see it counted', async ({ browser }) => {
  const brandContext = await browser.newContext()
  const brand = await brandContext.newPage()
  const adminContext = await browser.newContext()
  const admin = await adminContext.newPage()

  await test.step('a new brand signs up and creates its workspace, which waits for Global', async () => {
    await brand.goto('/sign-up')
    await brand.getByLabel(COPY.auth.nameLabel, { exact: true }).fill(BRAND.name)
    await brand.getByLabel(COPY.auth.emailLabel).fill(BRAND.email)
    await brand.getByLabel(COPY.auth.passwordLabel).fill(BRAND.password)
    await brand.getByRole('button', { name: COPY.auth.signUpAction }).click()
    await brand.waitForURL('**/app/new-workspace')
    await brand.getByLabel(COPY.workspace.nameLabel).fill(WORKSPACE)
    await brand.getByLabel(COPY.workspace.typeLabel).selectOption('Brand')
    await brand.getByLabel(COPY.workspace.countryLabel).selectOption('NG')
    await brand.getByRole('button', { name: COPY.workspace.createAction }).click()
    await expect(brand.getByRole('status').filter({ hasText: SHELL.banner.pending.text })).toBeVisible()
  })

  await test.step('Global approves the new advertiser', async () => {
    await signIn(admin, ADMIN)
    await admin.goto('/admin/review')
    const advertisers = box(admin, REVIEW.advertisers.title)
    const row = advertisers
      .locator('div')
      .filter({ has: admin.getByText(WORKSPACE, { exact: true }) })
      .filter({ has: admin.getByRole('button', { name: REVIEW.advertisers.approve, exact: true }) })
      .last()
    await row.getByRole('button', { name: REVIEW.advertisers.approve, exact: true }).click()
    await expectToast(admin, REVIEW.toast.workspaceApproved(WORKSPACE))
    await expect(admin.getByText(WORKSPACE, { exact: true })).toHaveCount(0)
  })

  await test.step('the brand is told, its banner is gone, and it submits a campaign for review', async () => {
    await brand.goto('/app')
    await expect(brand.getByRole('status').filter({ hasText: SHELL.banner.pending.text })).toHaveCount(0)
    await brand.getByRole('button', { name: SHELL.bell.label }).click()
    await expect(brand.getByRole('region', { name: SHELL.bell.label }).getByText(NOTIFY.workspaceApproved().title)).toBeVisible()
    await submitCampaign(brand, OFFER)
    await expect(brand.getByText(STATUS_LABEL.review, { exact: true })).toBeVisible()
  })

  await test.step('Global approves the campaign', async () => {
    await approveCampaign(admin, OFFER.headline)
  })

  let sharedUrl = ''
  await test.step('a Phoenix user finds the offer on the wall, opens it, takes a claim code and shares it', async () => {
    const wall = await adminContext.newPage() // the demo wall needs no sign-in; any browser stands in for Phoenix
    await wall.goto('/wall?country=NG')
    // The card's button takes no accessible name from its <article>, so find it by the headline inside.
    const card = wall.getByRole('button').filter({ has: wall.getByRole('heading', { name: OFFER.headline }) })
    await expect(card).toBeVisible()
    await card.click()
    // A code offer: the session's own code from POST /claims, reported as the claim.
    await wall.getByRole('button', { name: COPY.wall.claim, exact: true }).click()
    await expect(wall.getByLabel(COPY.wall.code)).toHaveText(/^PHX-[0-9A-Z]{4}$/)
    await wall.getByRole('button', { name: COPY.wall.share, exact: true }).click()
    const link = wall.getByRole('textbox', { name: COPY.wall.shareLead })
    await expect(link).toHaveValue(SHARE_URL)
    sharedUrl = await link.inputValue()
  })

  await test.step('a friend opens the link, shows the code, gets a link of their own and shares it', async () => {
    const friendContext = await browser.newContext()
    const friend = await friendContext.newPage()
    await friend.goto(sharedUrl)
    await expect(friend.getByRole('heading', { name: OFFER.headline })).toBeVisible()
    await friend.getByRole('button', { name: L.showCode }).click()
    // The friend's own claim code (spec 6.7), not the campaign's.
    await expect(friend.getByText(/PHX-[0-9A-Z]{4}/)).toBeVisible()
    await friend.getByLabel(L.nameLabel).fill('Ada')
    await friend.getByLabel(L.phoneLabel).fill('0803 123 4567')
    await friend.getByRole('button', { name: L.getLink }).click()
    // The code the SMS carried (pinned by OTP_TEST_CODE for the test server) confirms the number.
    await friend.getByLabel(L.otpLabel).fill('246810')
    await friend.getByRole('button', { name: L.otpVerify }).click()
    const mine = friend.getByRole('textbox', { name: L.copyLabel })
    await expect(mine).toHaveValue(/\/o\/[0-9A-Z]{8}$/)
    const myUrl = await mine.inputValue()
    expect(myUrl).not.toBe(sharedUrl)
    // They pass it on: the WhatsApp button hands off to WhatsApp with their own link in the message. The
    // hand-off is followed only as far as WhatsApp's address, so the test never leaves this machine.
    const whatsapp = await friend.getByRole('link', { name: L.whatsapp, exact: true }).getAttribute('href')
    expect(whatsapp).toBeTruthy()
    const handOff = await friend.request.get(whatsapp!, { maxRedirects: 0 })
    expect(handOff.status()).toBeGreaterThanOrEqual(300)
    expect(handOff.status()).toBeLessThan(400)
    const location = handOff.headers()['location']
    expect(location).toBeDefined()
    const target = new URL(location)
    expect(target.host).toBe('wa.me')
    expect(target.searchParams.get('text')).toContain(myUrl)
    await friendContext.close()
    // Their link opens the same offer for the next friend, which counts as a friend's open.
    const nextContext = await browser.newContext()
    const next = await nextContext.newPage()
    await next.goto(myUrl)
    await expect(next.getByRole('heading', { name: OFFER.headline })).toBeVisible()
    await nextContext.close()
  })

  await test.step("the brand's campaign page counts the impression, the claim, both shares, the friends' opens and the friend's claim", async () => {
    await brand.goto('/app')
    await brand.getByRole('link', { name: HOME.open }).click()
    await brand.waitForURL(CAMPAIGN_PAGE)
    await expect(brand.getByRole('heading', { name: OFFER.headline })).toBeVisible()
    await expect(metricValue(brand, CAMPAIGN_COPY.kpi.impressions)).toHaveText('1')
    await expect(metricValue(brand, CAMPAIGN_COPY.kpi.claims.code)).toHaveText('1')
    const sharing = box(brand, S.title)
    // A share counts once it goes out on a medium (spec §6.14.2): the wall's share and the friend's own WhatsApp.
    await expect(metricValue(brand, S.shares, sharing)).toHaveText('2')
    // The friend's open of the wall's link, and the next friend's open of the friend's own link.
    await expect(metricValue(brand, S.friendsOpened, sharing)).toHaveText('2')
    await expect(metricValue(brand, S.friendsClaimed, sharing)).toHaveText('1')
  })

  // The wall's session is a UUID: its sharer reads "Phoenix user · ••" and the session's last four characters.
  const SHARER = 'Phoenix user · ••[0-9a-f]{4}'
  const WHEN = ' · \\d{1,2} \\w{3}, \\d\\d:\\d\\d'
  const line = (what: string) => new RegExp(`^${what}${WHEN}$`)
  await test.step("Recent activity lists every step, newest first: the friend's claim attributed to the sharer, the held reward and why", async () => {
    const activity = box(brand, ACTIVITY.title)
    const lines = activity.getByRole('listitem')
    const FRIEND = '\\+234 80• ••• 4567'
    const expected = [
      line(`A friend of ${FRIEND} opened the offer`),
      line(`${FRIEND} shared via WhatsApp \\(friend of ${SHARER}\\)`),
      line(`\\d+ points for ${SHARER}`),
      line(`₦[\\d,]+ airtime for ${SHARER} held — ${REWARDS_LEDGER.reasons.no_phone}`),
      line(`A friend of ${SHARER} took claim code PHX-••••`),
      line(`A friend of ${SHARER} opened the offer`),
      line(`${SHARER} shared via WhatsApp`),
      line(`A Phoenix user took claim code PHX-••••`),
      line('A Phoenix user opened the offer'),
      new RegExp(`^1 impression from Phoenix · \\d{1,2} \\w{3}, \\d\\d:00–\\d\\d:00$`),
    ]
    await expect(lines).toHaveCount(expected.length)
    const texts = await lines.allTextContents()
    expected.forEach((re, i) => expect(texts[i]).toMatch(re))
    // The ids behind a line are its tooltip only: the claim's event, the payout it is keyed by and the friend's code.
    expect(await lines.nth(4).getAttribute('title')).toMatch(/^\w+ · \w+ · \w+$/)
    expect(texts.join(' ')).not.toContain('8031234567')
  })

  await test.step("the Sharing page opens the sharer's row to the chain: the friend's open, their claim and its reward", async () => {
    await brand.goto('/app/sharing')
    const sharers = box(brand, SHARERS.title)
    // The wall's sharer, not the friend whose row says "friend of" them.
    const row = sharers.locator('details').filter({ has: brand.locator('summary .ph', { hasText: new RegExp(`^${SHARER}$`) }) })
    await expect(row.locator('summary')).toContainText(SHARERS.counts(1, 1))
    await row.locator('summary').click()
    await expect(row.getByRole('listitem').filter({ hasText: `${SHARERS.friendClaim.code}, ` })).toContainText(REWARDS_LEDGER.reasons.no_phone)
    await expect(row.getByRole('listitem').filter({ hasText: SHARERS.friendOpen })).toBeVisible()
    await expect(row.getByRole('listitem').filter({ hasText: '+234 80• ••• 4567, a friend, got a link of their own and shared it via WhatsApp' })).toBeVisible()
  })

  await test.step("Global's held reward links into the brand's workspace, to its line in Recent activity", async () => {
    await admin.goto('/admin/rewards')
    const held = box(admin, REWARDS_LEDGER.heldTitle)
    // Entering a workspace is an action: a button that reads as the campaign's name, pressed twice here and entered once.
    await held.getByRole('button', { name: OFFER.name }).dblclick()
    await admin.waitForURL(/\/app\/campaigns\/[^/?]+\?line=reward-\w+$/)
    const lit = box(admin, ACTIVITY.title).locator('li[aria-current="true"]')
    await expect(lit).toHaveText(line(`₦[\\d,]+ airtime for ${SHARER} held — ${REWARDS_LEDGER.reasons.no_phone}`))
    await expect(lit).toBeInViewport()
    // The page opens at that line, so it leads back to the newest.
    await expect(box(admin, ACTIVITY.title).getByRole('link', { name: ACTIVITY.newest })).toBeVisible()
  })

  await test.step("a link offer's button sends the Phoenix user through its landing page to the brand, counted as a click", async () => {
    const offers = await (await brand.request.get('/api/v1/offers?country=KE', { headers: { Authorization: `Bearer ${KEY}` } })).json()
    const pesa = offers.offers.find((o: { headline: string }) => o.headline === PESA.headline)
    expect(pesa.cta).toMatchObject({ type: 'link', url: expect.stringMatching(/^http:\/\/localhost:3101\/o\/[0-9A-Z]{8}\?go=claim$/) })
    const ownerContext = await browser.newContext()
    const owner = await ownerContext.newPage()
    await signIn(owner, WANJIRU)
    await owner.goto(`/app/campaigns/${pesa.id}`)
    const clicks = metricValue(owner, CAMPAIGN_COPY.kpi.claims.link)
    const before = dollars(await clicks.textContent())

    const phoenixContext = await browser.newContext()
    // The click-through reaches the server for real; its redirect is read, not followed, so the test never leaves
    // this machine (a route does not see the request a redirect makes).
    let hop: { status: number; location?: string } | undefined
    await phoenixContext.route(/\/o\/[0-9A-Z]{8}\?go=claim$/, async (route) => {
      const res = await route.fetch({ maxRedirects: 0 })
      hop = { status: res.status(), location: res.headers()['location'] }
      await route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Pesa Link</title>' })
    })
    const wall = await phoenixContext.newPage()
    await wall.goto('/wall?country=KE')
    await wall.getByRole('button').filter({ has: wall.getByRole('heading', { name: PESA.headline }) }).click()
    const opened = phoenixContext.waitForEvent('page')
    await wall.getByRole('button', { name: API_COPY.ctaLabel, exact: true }).click()
    const site = await opened
    await expect(site).toHaveURL(pesa.cta.url)
    await expect.poll(() => hop).toEqual({ status: 302, location: PESA.brandUrl })
    await expect(async () => {
      await owner.reload()
      expect(dollars(await clicks.textContent())).toBe(before + 1)
    }).toPass()
    await phoenixContext.close()
    await ownerContext.close()
  })

  await test.step('an unknown link answers 410 Gone', async () => {
    const res = await brand.request.get('/o/NOPE0000')
    expect(res.status()).toBe(410)
  })

  await brandContext.close()
  await adminContext.close()
})
