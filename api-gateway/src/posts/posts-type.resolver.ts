import { Resolver, Args, Context, Info, Parent, ResolveField } from '@nestjs/graphql'
import { GraphQLResolveInfo } from 'graphql'

import { Post } from './post.model'
import { CommentsConnection } from '../comments/comment.model'
import { CommentsArgs } from '../comments/comment.args'
import { DataLoaders } from '../loaders/data-loaders'
import { User } from '../users/user.model'

import { QueryUtils } from '../utils/query.utils'

@Resolver(() => Post)
export class PostsTypeResolver {
  constructor(
    private readonly loaders: DataLoaders,

    private readonly queryUtils: QueryUtils
  ) {}

  @ResolveField('author', () => User)
  async getAuthor(@Parent() post: Post, @Context() context: object, @Info() info: GraphQLResolveInfo): Promise<User> {
    return this.loaders.of(context, info).users.load(post.author)
  }

  @ResolveField('comments', () => CommentsConnection, { nullable: true })
  async getComments(
    @Parent() post: Post,
    @Args() { q, first, last, before, after, where, orderBy }: CommentsArgs,
    @Context() context: object,
    @Info() info: GraphQLResolveInfo
  ): Promise<CommentsConnection> {
    const query = this.queryUtils.findMany([this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })

    return this.loaders.of(context, info).commentsBy('post', query).load(post.id)
  }
}
