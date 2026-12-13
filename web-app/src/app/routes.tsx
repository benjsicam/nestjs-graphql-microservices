import type { RouteObject } from 'react-router'

import { AccountPage } from '../account/AccountPage'
import { ForgotPasswordPage } from '../auth/ForgotPasswordPage'
import { LoginPage } from '../auth/LoginPage'
import { RequireAuth } from '../auth/RequireAuth'
import { ResetPasswordPage } from '../auth/ResetPasswordPage'
import { SignupPage } from '../auth/SignupPage'
import { FeedPage } from '../posts/FeedPage'
import { MyPostsPage } from '../posts/MyPostsPage'
import { EditPostPage, NewPostPage } from '../posts/PostEditorPage'
import { PostPage } from '../posts/PostPage'
import { UserPage } from '../users/UserPage'
import { NotFoundPage, RouteErrorPage } from './ErrorPages'
import { Layout } from './Layout'
import { ROUTES } from './routes.constants'

const CATCH_ALL = '*'

export const routes: RouteObject[] = [
  {
    Component: Layout,
    ErrorBoundary: RouteErrorPage,
    children: [
      { path: ROUTES.HOME, Component: FeedPage },
      { path: ROUTES.LOGIN, Component: LoginPage },
      { path: ROUTES.SIGNUP, Component: SignupPage },
      { path: ROUTES.FORGOT_PASSWORD, Component: ForgotPasswordPage },
      { path: ROUTES.RESET_PASSWORD, Component: ResetPasswordPage },
      { path: ROUTES.POST, Component: PostPage },
      {
        Component: RequireAuth,
        children: [
          { path: ROUTES.NEW_POST, Component: NewPostPage },
          { path: ROUTES.EDIT_POST, Component: EditPostPage },
          { path: ROUTES.MY_POSTS, Component: MyPostsPage },
          { path: ROUTES.ACCOUNT, Component: AccountPage },
          // The gateway shows users to signed-in users only
          { path: ROUTES.USER, Component: UserPage }
        ]
      },
      { path: CATCH_ALL, Component: NotFoundPage }
    ]
  }
]
