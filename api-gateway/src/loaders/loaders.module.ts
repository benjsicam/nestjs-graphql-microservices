import { Module, forwardRef } from '@nestjs/common'

import { CommentsModule } from '../comments/comments.module'
import { PostsModule } from '../posts/posts.module'
import { UsersModule } from '../users/users.module'
import { DataLoaders } from './data-loaders'

@Module({
  imports: [forwardRef(() => UsersModule), forwardRef(() => PostsModule), forwardRef(() => CommentsModule)],
  providers: [DataLoaders],
  exports: [DataLoaders]
})
export class LoadersModule {}
