'use client'

import { Check, ChevronDown, Download, Search } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { audienceQuery, PAGE_SIZES, type AudienceQuery, type AudienceSegment, type PageSize } from '@/lib/audience-params'
import { SHARING } from '@/lib/copy-sharing'
import { fmt } from '@/lib/format'

const A = SHARING.audience
const SEGMENTS: readonly AudienceSegment[] = ['all', 'sharers', 'converters', 'repeat']

export type AudienceCampaign = { id: string; name: string }
type Panel = 'campaigns' | 'segment' | 'per'


// The audience's one-line filter bar (the toolbar pattern: dropdown filters with a count on the
// button, the search inline, rows-per-page and Download on the right, every change applied as it is
// made). The campaign filter multi-selects; everything lands in the URL, so the server renders the
// result and Download takes exactly what the table shows.
export function AudienceFilters({
  campaigns,
  counts,
  segment,
  selected,
  q,
  per,
  reveal,
}: {
  campaigns: AudienceCampaign[]
  counts: Record<AudienceSegment, number>
  segment: AudienceSegment
  selected: string[]
  q: string
  per: PageSize
  // The number search and the download are only for the roles that may take numbers out.
  reveal: boolean
}) {
  const router = useRouter()
  const path = usePathname()
  const [open, setOpen] = useState<Panel | null>(null)
  const opener = useRef<HTMLElement | null>(null)

  // Any click outside the open panel and its button closes it; Escape closes and returns focus.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.(`[data-pop="${open}"]`)) setOpen(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(null)
      opener.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Every change rebuilds the URL from scratch; the page resets because a filter change means a new list.
  const push = (next: Partial<AudienceQuery>) => {
    const href = audienceQuery({ segment, selected, q, per, ...next })
    router.push(href === '?' ? path : `${path}${href}`)
  }

  const toggle = (which: Panel) => (e: React.MouseEvent<HTMLElement>) => {
    opener.current = e.currentTarget
    setOpen((o) => (o === which ? null : which))
  }
  const toggleCampaign = (id: string) =>
    push({ selected: selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id] })

  return (
    <div className="bar">
      {campaigns.length > 1 && (
        <div className="pop" data-pop="campaigns">
          <button type="button" className="pill" aria-expanded={open === 'campaigns'} aria-pressed={selected.length > 0} onClick={toggle('campaigns')}>
            {selected.length ? A.filters.campaigns(selected.length) : A.allCampaigns}
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {open === 'campaigns' && (
            <div className="notif on menu" role="menu">
              <div className="h">{A.filters.campaignsTitle}</div>
              {campaigns.map((c) => (
                <button key={c.id} type="button" className="row" role="menuitemcheckbox" aria-checked={selected.includes(c.id)} onClick={() => toggleCampaign(c.id)}>
                  <span className="tick">{selected.includes(c.id) && <Check size={14} aria-hidden="true" />}</span>
                  {c.name}
                </button>
              ))}
              {selected.length > 0 && (
                <button type="button" className="row clear" onClick={() => push({ selected: [] })}>
                  {A.filters.clear}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      <div className="pop" data-pop="segment">
        <button type="button" className="pill" aria-expanded={open === 'segment'} aria-pressed={segment !== 'all'} onClick={toggle('segment')}>
          {A.tabs[segment]}
          <i>{fmt(counts[segment])}</i>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        {open === 'segment' && (
          <div className="notif on menu" role="menu">
            <div className="h">{A.filters.segmentTitle}</div>
            {SEGMENTS.map((k) => (
              <button key={k} type="button" className="row" role="menuitemradio" aria-checked={k === segment} onClick={() => { setOpen(null); push({ segment: k }) }}>
                <span className="tick">{k === segment && <Check size={14} aria-hidden="true" />}</span>
                {A.tabs[k]}
                <i>{fmt(counts[k])}</i>
              </button>
            ))}
          </div>
        )}
      </div>
      {reveal && (
        <div className="find" role="search">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder={A.search}
            aria-label={A.search}
            onKeyDown={(e) => {
              if (e.key === 'Enter') push({ q: e.currentTarget.value.trim() })
            }}
            onBlur={(e) => {
              if (e.currentTarget.value.trim() !== q) push({ q: e.currentTarget.value.trim() })
            }}
          />
        </div>
      )}
      <div className="pop right" data-pop="per">
        <button type="button" className="pill" aria-expanded={open === 'per'} onClick={toggle('per')}>
          {A.filters.per(per)}
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        {open === 'per' && (
          <div className="notif on menu" role="menu">
            {PAGE_SIZES.map((n) => (
              <button key={n} type="button" className="row" role="menuitemradio" aria-checked={n === per} onClick={() => { setOpen(null); push({ per: n }) }}>
                <span className="tick">{n === per && <Check size={14} aria-hidden="true" />}</span>
                {A.filters.per(n)}
              </button>
            ))}
          </div>
        )}
      </div>
      {reveal && (
        <a className="pill" href={`/app/sharing/export${audienceQuery({ segment, q, selected, per })}`}>
          <Download size={14} aria-hidden="true" />
          {A.export}
        </a>
      )}
    </div>
  )
}
