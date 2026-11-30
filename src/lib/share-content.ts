import type { SupabaseClient } from '@supabase/supabase-js'

export type ShareContent = {
  diagramId?: string
  diagramData: unknown
  type: string
  title?: string
}

/**
 * What a share link should hold. Editors send the content itself; the diagram
 * viewer sends only the id of a saved diagram, which is then loaded and must
 * belong to `userId`. Returns null when there is nothing displayable to share.
 */
export async function resolveShareContent(
  db: SupabaseClient,
  userId: string,
  { diagramId, diagramData, type, title }: Partial<ShareContent>,
): Promise<ShareContent | null> {
  if (diagramData) {
    return type ? { diagramId, diagramData, type, title } : null
  }
  if (!diagramId) return null

  const { data, error } = await db
    .from('diagrams')
    .select('type, title, data')
    .eq('id', diagramId)
    .eq('user_id', userId)
  if (error) throw new Error(`Could not load diagram: ${error.message}`)

  const saved = data?.[0]
  if (!saved?.type || !saved.data) return null

  return { diagramId, diagramData: saved.data, type: saved.type, title: saved.title }
}
