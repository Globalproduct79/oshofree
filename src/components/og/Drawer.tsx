'use client'

import { X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

// A right-hand drawer over the page: a scrim, a panel that holds whatever the server rendered into it,
// and three ways out (the scrim, the close button, Escape) that all land on `closeHref` — the page as
// it was, filters intact. Server pages open it by rendering it with content; there is no client state
// beyond the Escape listener, so the drawer deep-links and survives reloads.
export function Drawer({ title, closeHref, children }: { title: string; closeHref: string; children: React.ReactNode }) {
  const router = useRouter()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') router.push(closeHref)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [router, closeHref])
  return (
    <div className="dwrap" role="dialog" aria-modal="true" aria-label={title}>
      <Link href={closeHref} className="scrim" aria-hidden="true" tabIndex={-1} />
      <aside className="drawer">
        <div className="dhead">
          <b>{title}</b>
          <Link href={closeHref} className="dclose" aria-label="Close">
            <X size={18} aria-hidden="true" />
          </Link>
        </div>
        <div className="dbody">{children}</div>
      </aside>
    </div>
  )
}
