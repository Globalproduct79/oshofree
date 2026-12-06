import { notFound } from 'next/navigation'
import { LinkButton } from '@/components/og'
import { PageHead } from '@/components/shell/PageHead'
import { PersonStory } from '@/components/sharing/PersonStory'
import { MAX_SHARERS, workspaceSharers } from '@/lib/activity'
import { SHARING } from '@/lib/copy-sharing'
import { db } from '@/lib/db'
import { can, requireMember } from '@/lib/permissions'

const P = SHARING.person

// One person of the audience, addressable on their own (deep links, new tabs); the same story also
// opens as the right-hand drawer over the Sharing page. The full number shows to the roles that act
// on campaigns; a Viewer reads the page with the number masked.
export default async function PersonPage({ params }: { params: Promise<{ consumerId: string }> }) {
  const { consumerId } = await params
  const { workspace: ws, role } = await requireMember('view')
  // Only a person this workspace's campaigns reached is its business to open.
  const consumer = await db.consumer.findFirst({
    where: { id: consumerId, shareLinks: { some: { campaign: { workspaceId: ws.id } } } },
  })
  if (!consumer) notFound()
  const reveal = can(role, 'campaigns')
  const { rows } = await workspaceSharers(ws.id, { sharer: `c:${consumer.id}`, limit: MAX_SHARERS })
  return (
    <>
      <PageHead
        crumb={[{ label: ws.name }, { label: SHARING.crumb, href: '/app/sharing' }, { label: P.crumb }]}
        title={P.crumb}
        lead={P.lead}
        actions={
          <LinkButton variant="ghost" href="/app/sharing">
            {P.back}
          </LinkButton>
        }
      />
      <PersonStory consumer={reveal ? consumer : { ...consumer, name: null }} rows={rows} reveal={reveal} />
    </>
  )
}
