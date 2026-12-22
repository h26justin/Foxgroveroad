import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { APPROVED_ROLES, requireRole } from '@/lib/auth'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { RECIPE_COLS } from '@/lib/gatherings/data'
import { createClient } from '@/lib/supabase/server'
import type { Recipe } from '@/lib/types/gatherings'
import RecipesClient from './RecipesClient'

export const metadata: Metadata = { title: 'Recipes' }

export default async function RecipesPage() {
  const profile = await requireRole(APPROVED_ROLES)
  if (!(await isFeatureEnabled('gatherings'))) redirect('/')
  const supabase = await createClient()
  const { data, error } = await supabase.from('recipes').select(RECIPE_COLS).order('category').order('title')
  return <RecipesClient recipes={(data ?? []) as Recipe[]} canEdit={profile.role !== 'cleaner' && !error} loadError={error ? 'Recipes couldn’t be loaded.' : null} />
}
