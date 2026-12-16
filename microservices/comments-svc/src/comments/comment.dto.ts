export class CommentDto {
  readonly id?: string
  readonly text?: string
  readonly author?: string
  readonly post?: string
  readonly createdAt?: string
  readonly updatedAt?: string
  readonly version?: number
  readonly postDraft?: boolean
  readonly postAuthor?: string
}
