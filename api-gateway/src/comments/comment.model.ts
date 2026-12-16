import { Field, ID, Int, ObjectType } from '@nestjs/graphql'

import { DeletePayload, ErrorPayload, PageInfo } from '../commons/commons.model'
import { DateTime } from '../graphql/scalars'

/**
 * A comment as the comments service returns it. `author` and `post` hold ids here; CommentsTypeResolver resolves
 * them into the `author: User!` and `post: Post!` fields.
 */
@ObjectType()
export class Comment {
  @Field(() => ID)
  id: string

  @Field()
  text: string

  author?: string

  post?: string

  /** Whether the post is a draft (left out when false): only the post's author may then read the comment. Not part of the schema. */
  postDraft?: boolean

  /** The post's author. Not part of the schema. */
  postAuthor?: string

  @Field(() => DateTime)
  createdAt: string

  @Field(() => DateTime)
  updatedAt: string

  @Field(() => Int)
  version: number
}

@ObjectType()
export class CommentEdge {
  @Field(() => Comment)
  node: Comment

  @Field()
  cursor: string
}

@ObjectType()
export class CommentsConnection {
  @Field(() => [CommentEdge])
  edges: CommentEdge[]

  @Field(() => PageInfo)
  pageInfo: PageInfo
}

@ObjectType()
export class CommentPayload {
  @Field(() => [ErrorPayload], { nullable: 'itemsAndList' })
  errors?: ErrorPayload[]

  @Field(() => Comment, { nullable: true })
  comment?: Comment
}

@ObjectType()
export class DeleteCommentPayload extends DeletePayload {}
