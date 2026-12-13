import { Resolver, Args, Context, Info, Parent, ResolveField } from '@nestjs/graphql'
import { GraphQLResolveInfo } from 'graphql'

import { User } from './user.model'
import { CommentsConnection } from '../comments/comment.model'
import { CommentsArgs } from '../comments/comment.args'
import { DataLoaders } from '../loaders/data-loaders'
import { PostsConnection } from '../posts/post.model'
import { PostsArgs } from '../posts/post.args'

import { QueryUtils } from '../utils/query.utils'

@Resolver(() => User)
export class UsersTypeResolver {
  constructor(
    private readonly loaders: DataLoaders,

    private readonly queryUtils: QueryUtils
  ) {}

  @ResolveField('posts', () => PostsConnection, { nullable: true })
  async getPosts(@Parent() user: User, @Args() { q, first, last, before, after, where, orderBy }: PostsArgs, @Context() context: object, @Info() info: GraphQLResolveInfo): Promise<PostsConnection> {
    const query = this.queryUtils.findMany([this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })

    return this.loaders.of(context, info).postsBy('author', query).load(user.id)
  }

  @ResolveField('comments', () => CommentsConnection, { nullable: true })
  async getComments(
    @Parent() user: User,
    @Args() { q, first, last, before, after, where, orderBy }: CommentsArgs,
    @Context() context: object,
    @Info() info: GraphQLResolveInfo
  ): Promise<CommentsConnection> {
    const query = this.queryUtils.findMany([this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })

    return this.loaders.of(context, info).commentsBy('author', query).load(user.id)
  }
}
