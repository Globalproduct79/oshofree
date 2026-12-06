'use server'

import { searchPlatform } from '@/lib/search'
import { requireAdmin } from '@/lib/session'

export async function platformSearchAction(q: string) {
  await requireAdmin()
  return searchPlatform(q)
}
