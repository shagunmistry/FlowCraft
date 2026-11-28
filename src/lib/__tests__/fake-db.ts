/** Minimal in-memory stand-in for the Supabase query builder, for tests. */
type Row = Record<string, any>

export function fakeDb(tables: Record<string, Row[]>, failOn: string[] = []) {
  const log: string[] = []
  const from = (table: string) => {
    tables[table] ??= []
    let op = 'select'
    let values: Row = {}
    const filters: [string, any][] = []
    const run = () => {
      const key = `${op}:${table}`
      log.push(key)
      if (failOn.includes(key)) return { data: null, error: { message: `${key} failed` } }
      const match = (r: Row) => filters.every(([c, v]) => r[c] === v)
      if (op === 'insert') {
        tables[table].push({ ...values })
        return { data: [values], error: null }
      }
      const hits = tables[table].filter(match)
      if (op === 'update') hits.forEach((r) => Object.assign(r, values))
      if (op === 'delete') tables[table] = tables[table].filter((r) => !match(r))
      return { data: hits, error: null }
    }
    const q: any = {
      select: () => q,
      insert: (v: Row | Row[]) => ((op = 'insert'), (values = Array.isArray(v) ? v[0] : v), q),
      update: (v: Row) => ((op = 'update'), (values = v), q),
      delete: () => ((op = 'delete'), q),
      eq: (c: string, v: any) => (filters.push([c, v]), q),
      then: (ok: any, bad: any) => Promise.resolve(run()).then(ok, bad),
    }
    return q
  }
  const auth = {
    admin: {
      deleteUser: async (id: string) => {
        log.push(`auth.delete:${id}`)
        return { error: null }
      },
    },
  }
  return { client: { from, auth } as any, tables, log }
}
