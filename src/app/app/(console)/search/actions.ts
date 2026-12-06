'use server'

import { searchWorkspace } from '@/lib/search'
import { requireMember } from '@/lib/permissions'

export async function searchAction(q: string) {
  const { workspace } = await requireMember('view')
  return searchWorkspace(workspace.id, q)
}
