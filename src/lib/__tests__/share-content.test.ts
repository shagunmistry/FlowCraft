import { describe, expect, it } from 'vitest'
import { resolveShareContent } from '@/lib/share-content'
import { fakeDb } from './fake-db'

const row = (over = {}) => ({
  id: 'd1',
  user_id: 'u1',
  type: 'flowchart',
  title: 'Mine',
  data: 'flowchart TD\n A-->B',
  image_url: null,
  ...over,
})
const db = (over = {}) => fakeDb({ diagrams: [row(over)] }).client

describe('resolveShareContent', () => {
  it('shares the content the caller sends', async () => {
    const body = { diagramId: 'd1', diagramData: 'graph TD', type: 'flowchart', title: 'T' }
    await expect(resolveShareContent(db(), 'u1', body)).resolves.toEqual(body)
  })

  it('loads the saved diagram when only its id is sent', async () => {
    await expect(resolveShareContent(db(), 'u1', { diagramId: 'd1' })).resolves.toEqual({
      diagramId: 'd1',
      diagramData: 'flowchart TD\n A-->B',
      type: 'flowchart',
      title: 'Mine',
    })
  })

  it('shares the picture of an illustration', async () => {
    const result = await resolveShareContent(
      db({ type: 'illustration', data: 'a prompt', image_url: 'https://x/i.png' }),
      'u1',
      { diagramId: 'd1' },
    )
    expect(result).toMatchObject({ diagramData: 'https://x/i.png' })
  })

  it("does not share another user's diagram", async () => {
    await expect(resolveShareContent(db(), 'u2', { diagramId: 'd1' })).resolves.toBeNull()
  })

  it('refuses content without a type, which share pages cannot display', async () => {
    await expect(
      resolveShareContent(db(), 'u1', { diagramId: 'd1', diagramData: 'graph TD' }),
    ).resolves.toBeNull()
  })

  it('refuses a request with neither content nor a saved diagram', async () => {
    await expect(resolveShareContent(db(), 'u1', {})).resolves.toBeNull()
  })

  it('throws on a database error', async () => {
    const broken = fakeDb({ diagrams: [row()] }, ['select:diagrams']).client
    await expect(resolveShareContent(broken, 'u1', { diagramId: 'd1' })).rejects.toThrow(/failed/)
  })
})
