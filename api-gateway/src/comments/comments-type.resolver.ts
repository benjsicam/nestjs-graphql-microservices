import { Resolver, Context, Info, Parent, ResolveField } from '@nestjs/graphql'
import { GraphQLResolveInfo } from 'graphql'

import { Comment } from './comment.model'
import { DataLoaders } from '../loaders/data-loaders'
import { Post } from '../posts/post.model'
import { User } from '../users/user.model'

@Resolver(() => Comment)
export class CommentsTypeResolver {
  constructor(private readonly loaders: DataLoaders) {}

  @ResolveField('author', () => User)
  async getAuthor(@Parent() comment: Comment, @Context() context: object, @Info() info: GraphQLResolveInfo): Promise<User> {
    return this.loaders.of(context, info).users.load(comment.author)
  }

  @ResolveField('post', () => Post)
  async getPost(@Parent() comment: Comment, @Context() context: object, @Info() info: GraphQLResolveInfo): Promise<Post> {
    return this.loaders.of(context, info).posts.load(comment.post)
  }
}
