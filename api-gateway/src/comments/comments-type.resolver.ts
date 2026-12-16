import { Resolver, Context, Info, Parent, ResolveField } from '@nestjs/graphql'
import { get } from 'lodash'
import { GraphQLResolveInfo } from 'graphql'

import { Comment } from './comment.model'
import { DataLoaders } from '../loaders/data-loaders'
import { isVisibleTo, Post } from '../posts/post.model'
import { notFoundError } from '../graphql/errors'
import { User } from '../users/user.model'

@Resolver(() => Comment)
export class CommentsTypeResolver {
  constructor(private readonly loaders: DataLoaders) {}

  @ResolveField('author', () => User)
  async getAuthor(@Parent() comment: Comment, @Context() context: object, @Info() info: GraphQLResolveInfo): Promise<User> {
    return this.loaders.of(context, info).users.load(comment.author)
  }

  /** The post, if the viewer may see it: NOT_FOUND for another user's draft, as the post query answers. */
  @ResolveField('post', () => Post)
  async getPost(@Parent() comment: Comment, @Context() context: object, @Info() info: GraphQLResolveInfo): Promise<Post> {
    const post = await this.loaders.of(context, info).posts.load(comment.post)
    const found = get(context, ['req', 'user'])

    if (!isVisibleTo(post, found?.session ? found.user : found)) throw notFoundError()

    return post
  }
}
