import { SHARING } from '@/lib/copy-sharing'
import { db } from '@/lib/db'
import { requireMember } from '@/lib/permissions'
import { audienceRows, audienceSegment } from '@/lib/sharer-network'

const A = SHARING.audience

// A CSV field: quoted when it holds a comma, quote or newline, and prefixed with a quote character when
// it starts like a spreadsheet formula (=, +, -, @), so a phone number such as +234… opens as text, not
// as a formula Excel tries to evaluate.
function cell(v: string | number): string {
  const s = String(v)
  const guarded = /^[=+\-@]/.test(s) ? `'${s}` : s
  return /[",\n]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded
}

// GET /app/sharing/export?segment=&q=&c= — the audience the page shows, every row, as a CSV download.
// Only the roles that act on campaigns may take the numbers out (the page's reveal rule); a Viewer gets
// 403, and a campaign the workspace does not have scopes to nothing rather than leaking another's.
export async function GET(req: Request): Promise<Response> {
  let m
  try {
    m = await requireMember('campaigns')
  } catch (e) {
    if (e === 'FORBIDDEN') return new Response(null, { status: 403 })
    throw e
  }
  const url = new URL(req.url)
  const segment = audienceSegment(url.searchParams.get('segment'))
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 40)
  const c = url.searchParams.get('c') ?? ''
  const scoped = c ? await db.campaign.findFirst({ where: { id: c, workspaceId: m.workspace.id }, select: { id: true } }) : null
  const { rows } = await audienceRows(m.workspace.id, {
    segment,
    limit: Number.POSITIVE_INFINITY,
    q,
    campaignId: c ? (scoped?.id ?? 'none') : undefined,
  })
  const lines = [
    A.csv.head.map(cell).join(','),
    ...rows.map((r) =>
      [
        r.phone, r.campaigns, r.shares, r.friendsBrought, r.claimsCaused,
        r.rewards.pending, r.rewards.paid, r.rewards.held, r.rewards.blocked,
        r.lastActiveAt ? r.lastActiveAt.toISOString().slice(0, 10) : '',
      ].map(cell).join(','),
    ),
  ]
  const day = new Date().toISOString().slice(0, 10)
  return new Response(`${lines.join('\n')}\n`, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${A.csv.file}-${segment}-${day}.csv"`,
      'cache-control': 'no-store',
    },
  })
}
