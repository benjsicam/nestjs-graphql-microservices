export interface IEdge<T> {
  node: T
  cursor: string
}

export interface IPageInfo {
  startCursor: string
  endCursor: string
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface IConnection<T> {
  edges: IEdge<T>[]
  pageInfo: IPageInfo
}
