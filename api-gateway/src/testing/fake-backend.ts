import { randomUUID } from 'crypto'
import { Observable, of, throwError } from 'rxjs'

/**
 * In-memory stand-ins for the gRPC microservices, used by the gateway's end-to-end tests.
 * They understand just enough of the query format (plain equality and _iLike) to exercise the resolvers.
 */

type Row = Record<string, any>

const matches = (row: Row, where: Row = {}): boolean =>
  Object.entries(where).every(([key, condition]) => {
    if (condition !== null && typeof condition === 'object' && '_iLike' in condition) {
      return String(row[key] ?? '').toLowerCase() === String(condition._iLike).toLowerCase()
    }

    return row[key] === condition
  })

const parse = (where?: string): Row => (where ? JSON.parse(where) : {})

export class FakeService {
  readonly rows: Row[] = []

  readonly calls: { method: string; args: any[] }[] = []

  private record(method: string, args: any[]): void {
    this.calls.push({ method, args })
  }

  find(query: Row = {}): Observable<Row> {
    this.record('find', [query])

    const rows = this.rows.filter((row) => matches(row, parse(query.where)))
    const edges = rows.slice(0, query.limit || rows.length).map((node) => ({ node, cursor: node.id }))

    return of({
      edges,
      pageInfo: {
        startCursor: edges[0]?.cursor ?? '',
        endCursor: edges[edges.length - 1]?.cursor ?? '',
        hasNextPage: edges.length < rows.length,
        hasPreviousPage: false
      }
    })
  }

  findById({ id }: { id: string }): Observable<Row> {
    this.record('findById', [{ id }])

    const row = this.rows.find((candidate) => candidate.id === id)

    return row ? of(row) : throwError(() => new Error('Record not found.'))
  }

  findOne(query: Row = {}): Observable<Row> {
    this.record('findOne', [query])

    const row = this.rows.find((candidate) => matches(candidate, parse(query.where)))

    return row ? of(row) : throwError(() => new Error('Record not found.'))
  }

  count(query: Row = {}): Observable<{ count: number }> {
    this.record('count', [query])

    return of({ count: this.rows.filter((row) => matches(row, parse(query.where))).length })
  }

  create(data: Row): Observable<Row> {
    this.record('create', [data])

    const now = new Date().toISOString()
    const row = { id: randomUUID(), ...data, createdAt: now, updatedAt: now, version: 0 }

    this.rows.push(row)

    return of(row)
  }

  update({ id, data }: { id: string; data: Row }, metadata?: any): Observable<Row> {
    this.record('update', [{ id, data }, metadata])

    const row = this.rows.find((candidate) => candidate.id === id)

    if (!row) return throwError(() => new Error('Record not found.'))

    if (metadata && row.author !== undefined && row.author !== metadata.get('user')[0]) {
      return throwError(() => new Error('You are not allowed to modify this record.'))
    }

    Object.assign(row, data, { version: row.version + 1, updatedAt: new Date().toISOString() })

    return of(row)
  }

  destroy(query: Row = {}): Observable<{ count: number }> {
    this.record('destroy', [query])

    const where = parse(query.where)
    const doomed = this.rows.filter((row) => matches(row, where))

    doomed.forEach((row) => this.rows.splice(this.rows.indexOf(row), 1))

    return of({ count: doomed.length })
  }
}

export const fakeClient = (service: unknown) => ({ getService: () => service })
