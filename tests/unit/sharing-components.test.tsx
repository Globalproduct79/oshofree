import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
vi.mock('next/navigation', async (o) => ({ ...(await o<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/app/sharing' }))
import { AudienceTable } from '@/components/sharing/AudienceTable'
import { Channels } from '@/components/sharing/Channels'
import { Chains } from '@/components/sharing/Chains'
import { LoopPanel } from '@/components/sharing/LoopPanel'
import { NetworkHero } from '@/components/sharing/NetworkHero'
import { fmt } from '@/lib/format'
import type { AudienceRow, Chain, NetworkSummary } from '@/lib/sharer-network'

// The Sharing page's opening section, as markup.

const summary: NetworkSummary = { people: 1204, joinedThisWeek: 86, weekly: [10, 20, 30, 40, 50, 60, 70, 86], pointsIssued: 120 }

describe('NetworkHero', () => {
  it('prints the people number, the week delta and hides a zero delta', () => {
    const m = renderToStaticMarkup(<NetworkHero s={summary} />)
    expect(m).toContain(fmt(1204))
    expect(m).toContain('Your network')
    expect(m).toContain('Named, reachable, built by your offers.')
    expect(m).toContain('+86 this week')
    expect(m).toContain(`${fmt(120)} points issued`)
    expect(m.match(/<rect /g)).toHaveLength(8)
    expect(renderToStaticMarkup(<NetworkHero s={{ ...summary, joinedThisWeek: 0 }} />)).not.toContain('this week')
  })
})

describe('LoopPanel', () => {
  it('words the viral coefficient from opens', () => {
    const m = renderToStaticMarkup(<LoopPanel shares={50} sOpens={20} sClaims={5} opens={100} />)
    expect(m).toContain("20% of opens come from a friend&#x27;s share")
    expect(m).toContain('How a share works')
    expect(m).toContain('<details')
    expect(m).toContain('Friend opens and claims')
    const z = renderToStaticMarkup(<LoopPanel shares={0} sOpens={0} sClaims={0} opens={0} />)
    expect(z).toContain('0% of opens')
    expect(z).not.toContain('NaN')
  })
})

describe('Chains', () => {
  const chain = (named: boolean): Chain => ({ sharer: { consumerId: named ? 'c9' : null, phone: named ? '+2348101114521' : null, phoneMasked: '···4521', named }, campaignName: 'Eid Data', friendsBrought: 3, claimsCaused: 2, rewardCents: 150 })
  it('labels anonymous sharers and shows the empty state', () => {
    const m = renderToStaticMarkup(<Chains reveal chains={[chain(false), chain(true)]} />)
    expect(m).toContain('Phoenix user ···4521')
    expect(m).toContain('+2348101114521')
    expect(m).toContain('Eid Data')
    expect(m).toContain('$1.50')
    expect(m.match(/Phoenix user/g)).toHaveLength(1)
    expect(renderToStaticMarkup(<Chains reveal chains={[]} />)).toContain('No chains yet. They appear when a friend claims through a share.')
  })
})

describe('Channels', () => {
  it('computes conversion per row', () => {
    const m = renderToStaticMarkup(<Channels rows={[{ via: 'WhatsApp', shares: 4, claims: 1 }, { via: 'SMS', shares: 0, claims: 0 }]} />)
    expect(m).toContain('WhatsApp')
    expect(m).toContain('25.0%')
    expect(m).not.toContain('NaN')
    expect(renderToStaticMarkup(<Channels rows={[]} />)).toContain('No shares yet.')
  })
})

describe('AudienceTable', () => {
  const row = (rewards: AudienceRow['rewards']): AudienceRow => ({ consumerId: 'c1', name: null, phone: '+2348021234521', phoneMasked: '···4521', campaigns: 2, shares: 5, friendsBrought: 3, claimsCaused: 1, rewards, lastActiveAt: new Date('2026-12-01T10:00:00Z') })
  const none = { pending: 0, paid: 0, held: 0, blocked: 0 }
  const counts = { all: 40, sharers: 20, converters: 10, repeat: 5 }

  it('the toolbar carries the segment and its count, and rows end in View', () => {
    const m = renderToStaticMarkup(<AudienceTable reveal q="" selected={[]} per={20} campaigns={[{ id: 'a', name: 'Eid Data' }, { id: 'b', name: 'Promo' }]} rows={[row(none)]} counts={counts} segment="converters" page={1} pages={2} />)
    expect(m).toContain('Your audience')
    // The segment dropdown button names the active segment with its count; a filter is marked pressed.
    expect(m).toContain('Converters')
    expect(m).toContain('<i>10</i>')
    expect(m).toMatch(/aria-pressed="true"/)
    expect(m).toContain('All campaigns')
    expect(m).toContain('20 per page')
    expect(m).toContain('+2348021234521')
    expect(m).toContain('1 Dec')
    // The row's action is a View button to the person page, not a link on the number.
    expect(m).toMatch(/href="\?[^"]*person=c1"[^>]*>View|View[\s\S]{0,40}person=c1/)
    expect(m).not.toMatch(/<a [^>]*>\+2348021234521/)
    expect(renderToStaticMarkup(<AudienceTable reveal q="" selected={[]} per={20} campaigns={[]} rows={[]} counts={counts} segment="all" page={1} pages={1} />)).toContain('No named people yet. The audience grows as consumers claim and share.')
  })

  it('rewards cell shows counts by status and an em dash when empty', () => {
    const m = renderToStaticMarkup(<AudienceTable reveal q="" selected={[]} per={20} campaigns={[]} rows={[row({ pending: 1, paid: 4, held: 0, blocked: 2 })]} counts={counts} segment="all" page={1} pages={1} />)
    expect(m).toContain('4 paid')
    expect(m).toContain('2 blocked')
    expect(m).not.toContain('1 pending')
    expect(m.indexOf('4 paid')).toBeLessThan(m.indexOf('2 blocked'))
    expect(renderToStaticMarkup(<AudienceTable reveal q="" selected={[]} per={20} campaigns={[]} rows={[row(none)]} counts={counts} segment="all" page={1} pages={1} />)).toMatch(/<td[^>]*>—<\/td>/)
  })


  it('a Viewer sees masked numbers and no search', () => {
    const m = renderToStaticMarkup(<AudienceTable reveal={false} q="" selected={[]} per={20} campaigns={[]} rows={[{ ...row(none), name: 'Ada Eze' }]} counts={counts} segment="all" page={1} pages={1} />)
    expect(m).toContain('···4521')
    expect(m).not.toContain('+2348021234521')
    expect(m).not.toContain('Search by phone number')
    expect(m).not.toContain('Ada Eze')
    const c = renderToStaticMarkup(<Chains reveal={false} chains={[{ sharer: { consumerId: 'c9', phone: '+2348101114521', phoneMasked: '···4521', named: true }, campaignName: 'Eid Data', friendsBrought: 3, claimsCaused: 2, rewardCents: 150 }]} />)
    expect(c).toContain('···4521')
    expect(c).not.toContain('+2348101114521')
  })

  it('the pager numbers the pages, keeps the filters, and hides itself for one page', () => {
    const m = renderToStaticMarkup(<AudienceTable reveal q="" selected={['a']} per={50} campaigns={[]} rows={[row(none)]} counts={counts} segment="sharers" page={2} pages={4} />)
    expect(m).toContain('href="?segment=sharers&amp;c=a&amp;per=50"')
    expect(m).toContain('href="?segment=sharers&amp;c=a&amp;per=50&amp;page=3"')
    expect(m).toMatch(/aria-current="page"[^>]*>2|>2<[^<]*aria-current/)
    expect(renderToStaticMarkup(<AudienceTable reveal q="" selected={[]} per={20} campaigns={[]} rows={[row(none)]} counts={{ ...counts, sharers: 1 }} segment="sharers" page={1} pages={1} />)).not.toContain('class="pager"')
  })
})
