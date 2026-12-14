/* eslint-disable */
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type CreateCommentInput = {
  post: string | number;
  text: string;
};

export type CreatePostInput = {
  body: string;
  published: boolean;
  title: string;
};

export type ForgotPasswordInput = {
  email: string;
};

export type LoginUserInput = {
  email: string;
  password: string;
};

export type ResetPasswordInput = {
  confirmPassword: string;
  newPassword: string;
  /** The token of the password reset link */
  token: string;
};

export type SignupUserInput = {
  age?: number | null | undefined;
  email: string;
  name: string;
  password: string;
};

export type UpdateCommentInput = {
  text?: string | null | undefined;
};

export type UpdateEmailInput = {
  currentPassword: string;
  email: string;
};

export type UpdatePasswordInput = {
  confirmPassword: string;
  currentPassword: string;
  newPassword: string;
};

export type UpdatePostInput = {
  body?: string | null | undefined;
  published?: boolean | null | undefined;
  title?: string | null | undefined;
};

export type UpdateProfileInput = {
  age?: number | null | undefined;
  name?: string | null | undefined;
};

export type UpdateProfileMutationVariables = Exact<{
  data: UpdateProfileInput;
}>;


export type UpdateProfileMutation = { updateProfile: { user: { id: string, name: string, email: string | null, age: number | null, createdAt: string } | null } };

export type UpdateEmailMutationVariables = Exact<{
  data: UpdateEmailInput;
}>;


export type UpdateEmailMutation = { updateEmail: { user: { id: string, name: string, email: string | null, age: number | null, createdAt: string } | null } };

export type UpdatePasswordMutationVariables = Exact<{
  data: UpdatePasswordInput;
}>;


export type UpdatePasswordMutation = { updatePassword: { user: { id: string, name: string, email: string | null, age: number | null, createdAt: string } | null } };

export type DeleteAccountMutationVariables = Exact<{ [key: string]: never; }>;


export type DeleteAccountMutation = { deleteAccount: { count: number | null } };

export type ViewerFieldsFragment = { id: string, name: string, email: string | null, age: number | null, createdAt: string };

export type MeQueryVariables = Exact<{ [key: string]: never; }>;


export type MeQuery = { me: { id: string, name: string, email: string | null, age: number | null, createdAt: string } };

export type SignupMutationVariables = Exact<{
  data: SignupUserInput;
}>;


export type SignupMutation = { signup: { user: { id: string } | null } };

export type LoginMutationVariables = Exact<{
  data: LoginUserInput;
}>;


export type LoginMutation = { login: { user: { id: string, name: string, email: string | null, age: number | null, createdAt: string } | null } };

export type LogoutMutationVariables = Exact<{ [key: string]: never; }>;


export type LogoutMutation = { logout: boolean };

export type ForgotPasswordMutationVariables = Exact<{
  data: ForgotPasswordInput;
}>;


export type ForgotPasswordMutation = { forgotPassword: boolean };

export type ResetPasswordMutationVariables = Exact<{
  data: ResetPasswordInput;
}>;


export type ResetPasswordMutation = { resetPassword: boolean };

export type CommentFieldsFragment = { id: string, text: string, createdAt: string, updatedAt: string, author: { id: string, name: string } };

export type PostCommentsQueryVariables = Exact<{
  post: string | number;
  first: number;
  after?: string | null | undefined;
}>;


export type PostCommentsQuery = { comments: { edges: Array<{ node: { id: string, text: string, createdAt: string, updatedAt: string, author: { id: string, name: string } } }>, pageInfo: { endCursor: string, hasNextPage: boolean } } | null };

export type CommentCountQueryVariables = Exact<{
  post: string | number;
}>;


export type CommentCountQuery = { commentCount: number };

export type CreateCommentMutationVariables = Exact<{
  data: CreateCommentInput;
}>;


export type CreateCommentMutation = { createComment: { comment: { id: string, text: string, createdAt: string, updatedAt: string, author: { id: string, name: string } } | null } };

export type UpdateCommentMutationVariables = Exact<{
  id: string | number;
  data: UpdateCommentInput;
}>;


export type UpdateCommentMutation = { updateComment: { comment: { id: string, text: string, createdAt: string, updatedAt: string, author: { id: string, name: string } } | null } };

export type DeleteCommentMutationVariables = Exact<{
  id: string | number;
}>;


export type DeleteCommentMutation = { deleteComment: { count: number | null } };

export type CommentAddedSubscriptionVariables = Exact<{
  post: string | number;
}>;


export type CommentAddedSubscription = { commentAdded: { id: string, text: string, createdAt: string, updatedAt: string, author: { id: string, name: string } } };

export type RefreshTokenMutationVariables = Exact<{ [key: string]: never; }>;


export type RefreshTokenMutation = { refreshToken: { user: { id: string } | null } };

export type PageInfoFieldsFragment = { endCursor: string, hasNextPage: boolean };

export type PostFieldsFragment = { id: string, title: string, body: string, published: boolean, createdAt: string, updatedAt: string, author: { id: string, name: string } };

export type FeedQueryVariables = Exact<{
  first: number;
  after?: string | null | undefined;
  q?: string | null | undefined;
}>;


export type FeedQuery = { posts: { edges: Array<{ node: { id: string, title: string, body: string, published: boolean, createdAt: string, updatedAt: string, author: { id: string, name: string } } }>, pageInfo: { endCursor: string, hasNextPage: boolean } } | null };

export type MyPostsQueryVariables = Exact<{
  first: number;
  after?: string | null | undefined;
}>;


export type MyPostsQuery = { myPosts: { edges: Array<{ node: { id: string, title: string, body: string, published: boolean, createdAt: string, updatedAt: string, author: { id: string, name: string } } }>, pageInfo: { endCursor: string, hasNextPage: boolean } } | null };

export type PostQueryVariables = Exact<{
  id: string | number;
}>;


export type PostQuery = { post: { id: string, title: string, body: string, published: boolean, createdAt: string, updatedAt: string, author: { id: string, name: string } } };

export type CreatePostMutationVariables = Exact<{
  data: CreatePostInput;
}>;


export type CreatePostMutation = { createPost: { post: { id: string, title: string, body: string, published: boolean, createdAt: string, updatedAt: string, author: { id: string, name: string } } | null } };

export type UpdatePostMutationVariables = Exact<{
  id: string | number;
  data: UpdatePostInput;
}>;


export type UpdatePostMutation = { updatePost: { post: { id: string, title: string, body: string, published: boolean, createdAt: string, updatedAt: string, author: { id: string, name: string } } | null } };

export type DeletePostMutationVariables = Exact<{
  id: string | number;
}>;


export type DeletePostMutation = { deletePost: { count: number | null } };

export type PostAddedSubscriptionVariables = Exact<{ [key: string]: never; }>;


export type PostAddedSubscription = { postAdded: { id: string, title: string, body: string, published: boolean, createdAt: string, updatedAt: string, author: { id: string, name: string } } };

export type UserProfileQueryVariables = Exact<{
  id: string | number;
  first: number;
  after?: string | null | undefined;
}>;


export type UserProfileQuery = { user: { id: string, name: string, createdAt: string, posts: { edges: Array<{ node: { id: string, title: string, body: string, published: boolean, createdAt: string, updatedAt: string, author: { id: string, name: string } } }>, pageInfo: { endCursor: string, hasNextPage: boolean } } | null } };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const ViewerFieldsFragmentDoc = new TypedDocumentString(`
    fragment ViewerFields on User {
  id
  name
  email
  age
  createdAt
}
    `, {"fragmentName":"ViewerFields"}) as unknown as TypedDocumentString<ViewerFieldsFragment, unknown>;
export const CommentFieldsFragmentDoc = new TypedDocumentString(`
    fragment CommentFields on Comment {
  id
  text
  createdAt
  updatedAt
  author {
    id
    name
  }
}
    `, {"fragmentName":"CommentFields"}) as unknown as TypedDocumentString<CommentFieldsFragment, unknown>;
export const PageInfoFieldsFragmentDoc = new TypedDocumentString(`
    fragment PageInfoFields on PageInfo {
  endCursor
  hasNextPage
}
    `, {"fragmentName":"PageInfoFields"}) as unknown as TypedDocumentString<PageInfoFieldsFragment, unknown>;
export const PostFieldsFragmentDoc = new TypedDocumentString(`
    fragment PostFields on Post {
  id
  title
  body
  published
  createdAt
  updatedAt
  author {
    id
    name
  }
}
    `, {"fragmentName":"PostFields"}) as unknown as TypedDocumentString<PostFieldsFragment, unknown>;
export const UpdateProfileDocument = new TypedDocumentString(`
    mutation UpdateProfile($data: UpdateProfileInput!) {
  updateProfile(data: $data) {
    user {
      ...ViewerFields
    }
  }
}
    fragment ViewerFields on User {
  id
  name
  email
  age
  createdAt
}`) as unknown as TypedDocumentString<UpdateProfileMutation, UpdateProfileMutationVariables>;
export const UpdateEmailDocument = new TypedDocumentString(`
    mutation UpdateEmail($data: UpdateEmailInput!) {
  updateEmail(data: $data) {
    user {
      ...ViewerFields
    }
  }
}
    fragment ViewerFields on User {
  id
  name
  email
  age
  createdAt
}`) as unknown as TypedDocumentString<UpdateEmailMutation, UpdateEmailMutationVariables>;
export const UpdatePasswordDocument = new TypedDocumentString(`
    mutation UpdatePassword($data: UpdatePasswordInput!) {
  updatePassword(data: $data) {
    user {
      ...ViewerFields
    }
  }
}
    fragment ViewerFields on User {
  id
  name
  email
  age
  createdAt
}`) as unknown as TypedDocumentString<UpdatePasswordMutation, UpdatePasswordMutationVariables>;
export const DeleteAccountDocument = new TypedDocumentString(`
    mutation DeleteAccount {
  deleteAccount {
    count
  }
}
    `) as unknown as TypedDocumentString<DeleteAccountMutation, DeleteAccountMutationVariables>;
export const MeDocument = new TypedDocumentString(`
    query Me {
  me {
    ...ViewerFields
  }
}
    fragment ViewerFields on User {
  id
  name
  email
  age
  createdAt
}`) as unknown as TypedDocumentString<MeQuery, MeQueryVariables>;
export const SignupDocument = new TypedDocumentString(`
    mutation Signup($data: SignupUserInput!) {
  signup(data: $data) {
    user {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<SignupMutation, SignupMutationVariables>;
export const LoginDocument = new TypedDocumentString(`
    mutation Login($data: LoginUserInput!) {
  login(data: $data) {
    user {
      ...ViewerFields
    }
  }
}
    fragment ViewerFields on User {
  id
  name
  email
  age
  createdAt
}`) as unknown as TypedDocumentString<LoginMutation, LoginMutationVariables>;
export const LogoutDocument = new TypedDocumentString(`
    mutation Logout {
  logout
}
    `) as unknown as TypedDocumentString<LogoutMutation, LogoutMutationVariables>;
export const ForgotPasswordDocument = new TypedDocumentString(`
    mutation ForgotPassword($data: ForgotPasswordInput!) {
  forgotPassword(data: $data)
}
    `) as unknown as TypedDocumentString<ForgotPasswordMutation, ForgotPasswordMutationVariables>;
export const ResetPasswordDocument = new TypedDocumentString(`
    mutation ResetPassword($data: ResetPasswordInput!) {
  resetPassword(data: $data)
}
    `) as unknown as TypedDocumentString<ResetPasswordMutation, ResetPasswordMutationVariables>;
export const PostCommentsDocument = new TypedDocumentString(`
    query PostComments($post: ID!, $first: Int!, $after: String) {
  comments(
    first: $first
    after: $after
    where: { post: { equals: $post } }
    orderBy: [{ createdAt: asc }]
  ) {
    edges {
      node {
        ...CommentFields
      }
    }
    pageInfo {
      ...PageInfoFields
    }
  }
}
    fragment CommentFields on Comment {
  id
  text
  createdAt
  updatedAt
  author {
    id
    name
  }
}
fragment PageInfoFields on PageInfo {
  endCursor
  hasNextPage
}`) as unknown as TypedDocumentString<PostCommentsQuery, PostCommentsQueryVariables>;
export const CommentCountDocument = new TypedDocumentString(`
    query CommentCount($post: ID!) {
  commentCount(where: { post: { equals: $post } })
}
    `) as unknown as TypedDocumentString<CommentCountQuery, CommentCountQueryVariables>;
export const CreateCommentDocument = new TypedDocumentString(`
    mutation CreateComment($data: CreateCommentInput!) {
  createComment(data: $data) {
    comment {
      ...CommentFields
    }
  }
}
    fragment CommentFields on Comment {
  id
  text
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<CreateCommentMutation, CreateCommentMutationVariables>;
export const UpdateCommentDocument = new TypedDocumentString(`
    mutation UpdateComment($id: ID!, $data: UpdateCommentInput!) {
  updateComment(id: $id, data: $data) {
    comment {
      ...CommentFields
    }
  }
}
    fragment CommentFields on Comment {
  id
  text
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<UpdateCommentMutation, UpdateCommentMutationVariables>;
export const DeleteCommentDocument = new TypedDocumentString(`
    mutation DeleteComment($id: ID!) {
  deleteComment(id: $id) {
    count
  }
}
    `) as unknown as TypedDocumentString<DeleteCommentMutation, DeleteCommentMutationVariables>;
export const CommentAddedDocument = new TypedDocumentString(`
    subscription CommentAdded($post: ID!) {
  commentAdded(post: $post) {
    ...CommentFields
  }
}
    fragment CommentFields on Comment {
  id
  text
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<CommentAddedSubscription, CommentAddedSubscriptionVariables>;
export const RefreshTokenDocument = new TypedDocumentString(`
    mutation RefreshToken {
  refreshToken {
    user {
      id
    }
  }
}
    `) as unknown as TypedDocumentString<RefreshTokenMutation, RefreshTokenMutationVariables>;
export const FeedDocument = new TypedDocumentString(`
    query Feed($first: Int!, $after: String, $q: String) {
  posts(
    first: $first
    after: $after
    q: $q
    where: { published: { equals: true } }
    orderBy: [{ createdAt: desc }]
  ) {
    edges {
      node {
        ...PostFields
      }
    }
    pageInfo {
      ...PageInfoFields
    }
  }
}
    fragment PageInfoFields on PageInfo {
  endCursor
  hasNextPage
}
fragment PostFields on Post {
  id
  title
  body
  published
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<FeedQuery, FeedQueryVariables>;
export const MyPostsDocument = new TypedDocumentString(`
    query MyPosts($first: Int!, $after: String) {
  myPosts(first: $first, after: $after, orderBy: [{ createdAt: desc }]) {
    edges {
      node {
        ...PostFields
      }
    }
    pageInfo {
      ...PageInfoFields
    }
  }
}
    fragment PageInfoFields on PageInfo {
  endCursor
  hasNextPage
}
fragment PostFields on Post {
  id
  title
  body
  published
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<MyPostsQuery, MyPostsQueryVariables>;
export const PostDocument = new TypedDocumentString(`
    query Post($id: ID!) {
  post(id: $id) {
    ...PostFields
  }
}
    fragment PostFields on Post {
  id
  title
  body
  published
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<PostQuery, PostQueryVariables>;
export const CreatePostDocument = new TypedDocumentString(`
    mutation CreatePost($data: CreatePostInput!) {
  createPost(data: $data) {
    post {
      ...PostFields
    }
  }
}
    fragment PostFields on Post {
  id
  title
  body
  published
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<CreatePostMutation, CreatePostMutationVariables>;
export const UpdatePostDocument = new TypedDocumentString(`
    mutation UpdatePost($id: ID!, $data: UpdatePostInput!) {
  updatePost(id: $id, data: $data) {
    post {
      ...PostFields
    }
  }
}
    fragment PostFields on Post {
  id
  title
  body
  published
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<UpdatePostMutation, UpdatePostMutationVariables>;
export const DeletePostDocument = new TypedDocumentString(`
    mutation DeletePost($id: ID!) {
  deletePost(id: $id) {
    count
  }
}
    `) as unknown as TypedDocumentString<DeletePostMutation, DeletePostMutationVariables>;
export const PostAddedDocument = new TypedDocumentString(`
    subscription PostAdded {
  postAdded {
    ...PostFields
  }
}
    fragment PostFields on Post {
  id
  title
  body
  published
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<PostAddedSubscription, PostAddedSubscriptionVariables>;
export const UserProfileDocument = new TypedDocumentString(`
    query UserProfile($id: ID!, $first: Int!, $after: String) {
  user(id: $id) {
    id
    name
    createdAt
    posts(
      first: $first
      after: $after
      where: { published: { equals: true } }
      orderBy: [{ createdAt: desc }]
    ) {
      edges {
        node {
          ...PostFields
        }
      }
      pageInfo {
        ...PageInfoFields
      }
    }
  }
}
    fragment PageInfoFields on PageInfo {
  endCursor
  hasNextPage
}
fragment PostFields on Post {
  id
  title
  body
  published
  createdAt
  updatedAt
  author {
    id
    name
  }
}`) as unknown as TypedDocumentString<UserProfileQuery, UserProfileQueryVariables>;