import { Resolver, Args, Context, Info, Parent, ResolveField } from '@nestjs/graphql'
import { GraphQLResolveInfo } from 'graphql'
import { get } from 'lodash'

import { User } from './user.model'
import { CommentsConnection } from '../comments/comment.model'
import { CommentsArgs } from '../comments/comment.args'
import { commentsVisibleTo } from '../comments/comment-visibility'
import { DataLoaders } from '../loaders/data-loaders'
import { PostsConnection, visibleTo } from '../posts/post.model'
import { EmailAddress } from '../graphql/scalars'
import { PostsArgs } from '../posts/post.args'

import { QueryUtils } from '../utils/query.utils'

/**
 * The signed-in user of an operation, once an auth guard has found them (none on public operations without a token):
 * the user itself, or the user of a refresh session (refreshToken).
 */
const viewerOf = (context: object): { id: string } | undefined => {
  const found = get(context, ['req', 'user'])

  return found?.session ? found.user : found
}

@Resolver(() => User)
export class UsersTypeResolver {
  constructor(
    private readonly loaders: DataLoaders,

    private readonly queryUtils: QueryUtils
  ) {}

  /** Only to the user themselves: null for anyone else, so that the API does not hand out every member's email. */
  @ResolveField('email', () => EmailAddress, { nullable: true })
  getEmail(@Parent() user: User, @Context() context: object): string | null {
    return viewerOf(context)?.id === user.id ? user.email : null
  }

  /** Published posts, and drafts only to their author. */
  @ResolveField('posts', () => PostsConnection, { nullable: true })
  async getPosts(@Parent() user: User, @Args() { q, first, last, before, after, where, orderBy }: PostsArgs, @Context() context: object, @Info() info: GraphQLResolveInfo): Promise<PostsConnection> {
    const query = this.queryUtils.findMany([visibleTo(viewerOf(context)), this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })

    return this.loaders.of(context, info).postsBy('author', query).load(user.id)
  }

  @ResolveField('comments', () => CommentsConnection, { nullable: true })
  async getComments(
    @Parent() user: User,
    @Args() { q, first, last, before, after, where, orderBy }: CommentsArgs,
    @Context() context: object,
    @Info() info: GraphQLResolveInfo
  ): Promise<CommentsConnection> {
    // The comments on published posts, and on the viewer's own drafts
    const query = this.queryUtils.findMany([commentsVisibleTo(viewerOf(context)), this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })

    return this.loaders.of(context, info).commentsBy('author', query).load(user.id)
  }
}
