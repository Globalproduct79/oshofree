import { PageHead } from '@/components/shell/PageHead'
import { Box } from '@/components/og'
import { AUTH_AND_LIMITS, contractBoxes, REFERENCE_BOXES } from '@/lib/api-docs'
import { appUrl } from '@/lib/app-url'

import { API_COPY } from '@/lib/copy-api'
import { SHELL } from '@/lib/copy-shell'
import { db } from '@/lib/db'
import { fd } from '@/lib/format'
import { requireAdmin } from '@/lib/session'
import { RotateKey } from './RotateKey'
import { DocSection, ErrorsBox, Rich } from './sections'

const K = API_COPY.keys

// Documentation (GLB §2.6), plus the Keys box Global uses to rotate Phoenix's key (spec §6.14.7).
// Gated here as well as in the layout: Next can render a page without its layout.
export default async function ApiDocsPage() {
  await requireAdmin()
  // The same base every handed-out URL is built on.
  const base = appUrl()
  const now = new Date()
  const phoenix = await db.channel.findUnique({ where: { key: 'phoenix' } })

  return (
    <>
      <PageHead
        crumb={[{ label: SHELL.groups.platform }, { label: API_COPY.crumb }]}
        title={API_COPY.title}
        lead={API_COPY.lead}
        actions={phoenix && <RotateKey />}
      />
      <div className="two">
        <div>
          {contractBoxes(base).map((box) => (
            <DocSection key={box.id} box={box} />
          ))}
        </div>
        <div>
          <DocSection box={AUTH_AND_LIMITS} />
          <Box title={K.title} sub={<Rich text={K.environments(base)} />}>
            <table>
              <tbody>
                <tr>
                  <td>
                    <b>{K.channel}</b>
                  </td>
                  <td>{phoenix ? K.created(fd(phoenix.keyCreatedAt, 'UTC')) : K.notSetUp}</td>
                </tr>
              </tbody>
            </table>
          </Box>
          {REFERENCE_BOXES.map((box) => (
            <DocSection key={box.id} box={box} />
          ))}
          <ErrorsBox />
        </div>
      </div>
    </>
  )
}
