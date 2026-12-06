import { COPY } from '@/lib/copy'
import { SHELL } from '@/lib/copy-shell'

// The onboarding split (6 Dec): the product on the left, the door on the right. The left panel shows the thing
// OshoFree makes — an offer card and the share chain that pays airtime — drawn with the console's own pieces, so
// the first screen already looks like the product. Below 981px the panel folds to a slim brand bar.
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const A = COPY.auth
  return (
    <main className="auth">
      <aside className="art">
        <div className="lockup">
          <div className="lg" aria-hidden="true">{SHELL.brand.tile}</div>
          <div>
            <b>{SHELL.brand.product}</b>
            <small>{A.tagline}</small>
          </div>
        </div>
        <div className="show" aria-hidden="true">
          <div className="offer">
            <div className="thumb">{A.panel.tileInitials}</div>
            <div className="of">
              <b>{A.panel.tileHeadline}</b>
              <small>{A.panel.tileBrand}</small>
              <span className="chip">{A.panel.tileReward}</span>
            </div>
          </div>
          <ol className="chain">
            {A.panel.chain.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
        <p className="line">{A.panel.line}</p>
      </aside>
      <div className="pane">{children}</div>
    </main>
  )
}
