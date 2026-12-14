import { Field, ID, Int, ObjectType } from '@nestjs/graphql'

import { DeletePayload, ErrorPayload, PageInfo } from '../commons/commons.model'
import { DateTime } from '../graphql/scalars'

/**
 * A post as the posts service returns it. `author` holds an id here; PostsTypeResolver resolves it into the
 * `author: User!` field, and adds the `comments` connection.
 */
@ObjectType()
export class Post {
  @Field(() => ID)
  id: string

  @Field()
  title: string

  @Field()
  body: string

  @Field()
  published: boolean

  author?: string

  @Field(() => DateTime)
  createdAt: string

  @Field(() => DateTime)
  updatedAt: string

  @Field(() => Int)
  version: number
}

@ObjectType()
export class PostEdge {
  @Field(() => Post)
  node: Post

  @Field()
  cursor: string
}

@ObjectType()
export class PostsConnection {
  @Field(() => [PostEdge])
  edges: PostEdge[]

  @Field(() => PageInfo)
  pageInfo: PageInfo
}

@ObjectType()
export class PostPayload {
  @Field(() => [ErrorPayload], { nullable: 'itemsAndList' })
  errors?: ErrorPayload[]

  @Field(() => Post, { nullable: true })
  post?: Post
}

@ObjectType()
export class DeletePostPayload extends DeletePayload {}

/** The posts a viewer may see: every published post, and their own drafts. */
export const visibleTo = (viewer?: { id: string }) => (viewer ? { OR: [{ published: true }, { author: viewer.id }] } : { published: true })

/** Whether a viewer (or no one signed in) may see a post: a draft only shows to its author. */
export const isVisibleTo = (post: Post, viewer?: { id: string }): boolean => post.published || (viewer !== undefined && post.author === viewer.id)
