/* eslint-disable */
import * as types from './graphql';



/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "\n  mutation UpdateProfile($data: UpdateProfileInput!) {\n    updateProfile(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n": typeof types.UpdateProfileDocument,
    "\n  mutation UpdateEmail($data: UpdateEmailInput!) {\n    updateEmail(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n": typeof types.UpdateEmailDocument,
    "\n  mutation UpdatePassword($data: UpdatePasswordInput!) {\n    updatePassword(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n": typeof types.UpdatePasswordDocument,
    "\n  mutation DeleteAccount {\n    deleteAccount {\n      count\n    }\n  }\n": typeof types.DeleteAccountDocument,
    "\n  fragment ViewerFields on User {\n    id\n    name\n    email\n    age\n    createdAt\n  }\n": typeof types.ViewerFieldsFragmentDoc,
    "\n  query Me {\n    me {\n      ...ViewerFields\n    }\n  }\n": typeof types.MeDocument,
    "\n  mutation Signup($data: SignupUserInput!) {\n    signup(data: $data) {\n      user {\n        id\n      }\n    }\n  }\n": typeof types.SignupDocument,
    "\n  mutation Login($data: LoginUserInput!) {\n    login(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n": typeof types.LoginDocument,
    "\n  mutation Logout {\n    logout\n  }\n": typeof types.LogoutDocument,
    "\n  mutation ForgotPassword($data: ForgotPasswordInput!) {\n    forgotPassword(data: $data)\n  }\n": typeof types.ForgotPasswordDocument,
    "\n  mutation ResetPassword($data: ResetPasswordInput!) {\n    resetPassword(data: $data)\n  }\n": typeof types.ResetPasswordDocument,
    "\n  fragment CommentFields on Comment {\n    id\n    text\n    createdAt\n    updatedAt\n    author {\n      id\n      name\n    }\n  }\n": typeof types.CommentFieldsFragmentDoc,
    "\n  query PostComments($post: ID!, $first: Int!, $after: String) {\n    comments(first: $first, after: $after, where: { post: { equals: $post } }, orderBy: [{ createdAt: asc }]) {\n      edges {\n        node {\n          ...CommentFields\n        }\n      }\n      pageInfo {\n        ...PageInfoFields\n      }\n    }\n  }\n": typeof types.PostCommentsDocument,
    "\n  query CommentCount($post: ID!) {\n    commentCount(where: { post: { equals: $post } })\n  }\n": typeof types.CommentCountDocument,
    "\n  mutation CreateComment($data: CreateCommentInput!) {\n    createComment(data: $data) {\n      comment {\n        ...CommentFields\n      }\n    }\n  }\n": typeof types.CreateCommentDocument,
    "\n  mutation UpdateComment($id: ID!, $data: UpdateCommentInput!) {\n    updateComment(id: $id, data: $data) {\n      comment {\n        ...CommentFields\n      }\n    }\n  }\n": typeof types.UpdateCommentDocument,
    "\n  mutation DeleteComment($id: ID!) {\n    deleteComment(id: $id) {\n      count\n    }\n  }\n": typeof types.DeleteCommentDocument,
    "\n  subscription CommentAdded($post: ID!) {\n    commentAdded(post: $post) {\n      ...CommentFields\n    }\n  }\n": typeof types.CommentAddedDocument,
    "\n  mutation RefreshToken {\n    refreshToken {\n      user {\n        id\n      }\n    }\n  }\n": typeof types.RefreshTokenDocument,
    "\n  fragment PageInfoFields on PageInfo {\n    endCursor\n    hasNextPage\n  }\n": typeof types.PageInfoFieldsFragmentDoc,
    "\n  fragment PostFields on Post {\n    id\n    title\n    body\n    published\n    createdAt\n    updatedAt\n    author {\n      id\n      name\n    }\n  }\n": typeof types.PostFieldsFragmentDoc,
    "\n  query Feed($first: Int!, $after: String, $q: String) {\n    posts(first: $first, after: $after, q: $q, where: { published: { equals: true } }, orderBy: [{ createdAt: desc }]) {\n      edges {\n        node {\n          ...PostFields\n        }\n      }\n      pageInfo {\n        ...PageInfoFields\n      }\n    }\n  }\n": typeof types.FeedDocument,
    "\n  query MyPosts($first: Int!, $after: String) {\n    myPosts(first: $first, after: $after, orderBy: [{ createdAt: desc }]) {\n      edges {\n        node {\n          ...PostFields\n        }\n      }\n      pageInfo {\n        ...PageInfoFields\n      }\n    }\n  }\n": typeof types.MyPostsDocument,
    "\n  query Post($id: ID!) {\n    post(id: $id) {\n      ...PostFields\n    }\n  }\n": typeof types.PostDocument,
    "\n  mutation CreatePost($data: CreatePostInput!) {\n    createPost(data: $data) {\n      post {\n        ...PostFields\n      }\n    }\n  }\n": typeof types.CreatePostDocument,
    "\n  mutation UpdatePost($id: ID!, $data: UpdatePostInput!) {\n    updatePost(id: $id, data: $data) {\n      post {\n        ...PostFields\n      }\n    }\n  }\n": typeof types.UpdatePostDocument,
    "\n  mutation DeletePost($id: ID!) {\n    deletePost(id: $id) {\n      count\n    }\n  }\n": typeof types.DeletePostDocument,
    "\n  subscription PostAdded {\n    postAdded {\n      ...PostFields\n    }\n  }\n": typeof types.PostAddedDocument,
    "\n  query UserProfile($id: ID!, $first: Int!, $after: String) {\n    user(id: $id) {\n      id\n      name\n      createdAt\n      posts(first: $first, after: $after, where: { published: { equals: true } }, orderBy: [{ createdAt: desc }]) {\n        edges {\n          node {\n            ...PostFields\n          }\n        }\n        pageInfo {\n          ...PageInfoFields\n        }\n      }\n    }\n  }\n": typeof types.UserProfileDocument,
};
const documents: Documents = {
    "\n  mutation UpdateProfile($data: UpdateProfileInput!) {\n    updateProfile(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n": types.UpdateProfileDocument,
    "\n  mutation UpdateEmail($data: UpdateEmailInput!) {\n    updateEmail(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n": types.UpdateEmailDocument,
    "\n  mutation UpdatePassword($data: UpdatePasswordInput!) {\n    updatePassword(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n": types.UpdatePasswordDocument,
    "\n  mutation DeleteAccount {\n    deleteAccount {\n      count\n    }\n  }\n": types.DeleteAccountDocument,
    "\n  fragment ViewerFields on User {\n    id\n    name\n    email\n    age\n    createdAt\n  }\n": types.ViewerFieldsFragmentDoc,
    "\n  query Me {\n    me {\n      ...ViewerFields\n    }\n  }\n": types.MeDocument,
    "\n  mutation Signup($data: SignupUserInput!) {\n    signup(data: $data) {\n      user {\n        id\n      }\n    }\n  }\n": types.SignupDocument,
    "\n  mutation Login($data: LoginUserInput!) {\n    login(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n": types.LoginDocument,
    "\n  mutation Logout {\n    logout\n  }\n": types.LogoutDocument,
    "\n  mutation ForgotPassword($data: ForgotPasswordInput!) {\n    forgotPassword(data: $data)\n  }\n": types.ForgotPasswordDocument,
    "\n  mutation ResetPassword($data: ResetPasswordInput!) {\n    resetPassword(data: $data)\n  }\n": types.ResetPasswordDocument,
    "\n  fragment CommentFields on Comment {\n    id\n    text\n    createdAt\n    updatedAt\n    author {\n      id\n      name\n    }\n  }\n": types.CommentFieldsFragmentDoc,
    "\n  query PostComments($post: ID!, $first: Int!, $after: String) {\n    comments(first: $first, after: $after, where: { post: { equals: $post } }, orderBy: [{ createdAt: asc }]) {\n      edges {\n        node {\n          ...CommentFields\n        }\n      }\n      pageInfo {\n        ...PageInfoFields\n      }\n    }\n  }\n": types.PostCommentsDocument,
    "\n  query CommentCount($post: ID!) {\n    commentCount(where: { post: { equals: $post } })\n  }\n": types.CommentCountDocument,
    "\n  mutation CreateComment($data: CreateCommentInput!) {\n    createComment(data: $data) {\n      comment {\n        ...CommentFields\n      }\n    }\n  }\n": types.CreateCommentDocument,
    "\n  mutation UpdateComment($id: ID!, $data: UpdateCommentInput!) {\n    updateComment(id: $id, data: $data) {\n      comment {\n        ...CommentFields\n      }\n    }\n  }\n": types.UpdateCommentDocument,
    "\n  mutation DeleteComment($id: ID!) {\n    deleteComment(id: $id) {\n      count\n    }\n  }\n": types.DeleteCommentDocument,
    "\n  subscription CommentAdded($post: ID!) {\n    commentAdded(post: $post) {\n      ...CommentFields\n    }\n  }\n": types.CommentAddedDocument,
    "\n  mutation RefreshToken {\n    refreshToken {\n      user {\n        id\n      }\n    }\n  }\n": types.RefreshTokenDocument,
    "\n  fragment PageInfoFields on PageInfo {\n    endCursor\n    hasNextPage\n  }\n": types.PageInfoFieldsFragmentDoc,
    "\n  fragment PostFields on Post {\n    id\n    title\n    body\n    published\n    createdAt\n    updatedAt\n    author {\n      id\n      name\n    }\n  }\n": types.PostFieldsFragmentDoc,
    "\n  query Feed($first: Int!, $after: String, $q: String) {\n    posts(first: $first, after: $after, q: $q, where: { published: { equals: true } }, orderBy: [{ createdAt: desc }]) {\n      edges {\n        node {\n          ...PostFields\n        }\n      }\n      pageInfo {\n        ...PageInfoFields\n      }\n    }\n  }\n": types.FeedDocument,
    "\n  query MyPosts($first: Int!, $after: String) {\n    myPosts(first: $first, after: $after, orderBy: [{ createdAt: desc }]) {\n      edges {\n        node {\n          ...PostFields\n        }\n      }\n      pageInfo {\n        ...PageInfoFields\n      }\n    }\n  }\n": types.MyPostsDocument,
    "\n  query Post($id: ID!) {\n    post(id: $id) {\n      ...PostFields\n    }\n  }\n": types.PostDocument,
    "\n  mutation CreatePost($data: CreatePostInput!) {\n    createPost(data: $data) {\n      post {\n        ...PostFields\n      }\n    }\n  }\n": types.CreatePostDocument,
    "\n  mutation UpdatePost($id: ID!, $data: UpdatePostInput!) {\n    updatePost(id: $id, data: $data) {\n      post {\n        ...PostFields\n      }\n    }\n  }\n": types.UpdatePostDocument,
    "\n  mutation DeletePost($id: ID!) {\n    deletePost(id: $id) {\n      count\n    }\n  }\n": types.DeletePostDocument,
    "\n  subscription PostAdded {\n    postAdded {\n      ...PostFields\n    }\n  }\n": types.PostAddedDocument,
    "\n  query UserProfile($id: ID!, $first: Int!, $after: String) {\n    user(id: $id) {\n      id\n      name\n      createdAt\n      posts(first: $first, after: $after, where: { published: { equals: true } }, orderBy: [{ createdAt: desc }]) {\n        edges {\n          node {\n            ...PostFields\n          }\n        }\n        pageInfo {\n          ...PageInfoFields\n        }\n      }\n    }\n  }\n": types.UserProfileDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UpdateProfile($data: UpdateProfileInput!) {\n    updateProfile(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n"): typeof import('./graphql').UpdateProfileDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UpdateEmail($data: UpdateEmailInput!) {\n    updateEmail(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n"): typeof import('./graphql').UpdateEmailDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UpdatePassword($data: UpdatePasswordInput!) {\n    updatePassword(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n"): typeof import('./graphql').UpdatePasswordDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DeleteAccount {\n    deleteAccount {\n      count\n    }\n  }\n"): typeof import('./graphql').DeleteAccountDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment ViewerFields on User {\n    id\n    name\n    email\n    age\n    createdAt\n  }\n"): typeof import('./graphql').ViewerFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Me {\n    me {\n      ...ViewerFields\n    }\n  }\n"): typeof import('./graphql').MeDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation Signup($data: SignupUserInput!) {\n    signup(data: $data) {\n      user {\n        id\n      }\n    }\n  }\n"): typeof import('./graphql').SignupDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation Login($data: LoginUserInput!) {\n    login(data: $data) {\n      user {\n        ...ViewerFields\n      }\n    }\n  }\n"): typeof import('./graphql').LoginDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation Logout {\n    logout\n  }\n"): typeof import('./graphql').LogoutDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ForgotPassword($data: ForgotPasswordInput!) {\n    forgotPassword(data: $data)\n  }\n"): typeof import('./graphql').ForgotPasswordDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation ResetPassword($data: ResetPasswordInput!) {\n    resetPassword(data: $data)\n  }\n"): typeof import('./graphql').ResetPasswordDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment CommentFields on Comment {\n    id\n    text\n    createdAt\n    updatedAt\n    author {\n      id\n      name\n    }\n  }\n"): typeof import('./graphql').CommentFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query PostComments($post: ID!, $first: Int!, $after: String) {\n    comments(first: $first, after: $after, where: { post: { equals: $post } }, orderBy: [{ createdAt: asc }]) {\n      edges {\n        node {\n          ...CommentFields\n        }\n      }\n      pageInfo {\n        ...PageInfoFields\n      }\n    }\n  }\n"): typeof import('./graphql').PostCommentsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query CommentCount($post: ID!) {\n    commentCount(where: { post: { equals: $post } })\n  }\n"): typeof import('./graphql').CommentCountDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreateComment($data: CreateCommentInput!) {\n    createComment(data: $data) {\n      comment {\n        ...CommentFields\n      }\n    }\n  }\n"): typeof import('./graphql').CreateCommentDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UpdateComment($id: ID!, $data: UpdateCommentInput!) {\n    updateComment(id: $id, data: $data) {\n      comment {\n        ...CommentFields\n      }\n    }\n  }\n"): typeof import('./graphql').UpdateCommentDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DeleteComment($id: ID!) {\n    deleteComment(id: $id) {\n      count\n    }\n  }\n"): typeof import('./graphql').DeleteCommentDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  subscription CommentAdded($post: ID!) {\n    commentAdded(post: $post) {\n      ...CommentFields\n    }\n  }\n"): typeof import('./graphql').CommentAddedDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation RefreshToken {\n    refreshToken {\n      user {\n        id\n      }\n    }\n  }\n"): typeof import('./graphql').RefreshTokenDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment PageInfoFields on PageInfo {\n    endCursor\n    hasNextPage\n  }\n"): typeof import('./graphql').PageInfoFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment PostFields on Post {\n    id\n    title\n    body\n    published\n    createdAt\n    updatedAt\n    author {\n      id\n      name\n    }\n  }\n"): typeof import('./graphql').PostFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Feed($first: Int!, $after: String, $q: String) {\n    posts(first: $first, after: $after, q: $q, where: { published: { equals: true } }, orderBy: [{ createdAt: desc }]) {\n      edges {\n        node {\n          ...PostFields\n        }\n      }\n      pageInfo {\n        ...PageInfoFields\n      }\n    }\n  }\n"): typeof import('./graphql').FeedDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query MyPosts($first: Int!, $after: String) {\n    myPosts(first: $first, after: $after, orderBy: [{ createdAt: desc }]) {\n      edges {\n        node {\n          ...PostFields\n        }\n      }\n      pageInfo {\n        ...PageInfoFields\n      }\n    }\n  }\n"): typeof import('./graphql').MyPostsDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query Post($id: ID!) {\n    post(id: $id) {\n      ...PostFields\n    }\n  }\n"): typeof import('./graphql').PostDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation CreatePost($data: CreatePostInput!) {\n    createPost(data: $data) {\n      post {\n        ...PostFields\n      }\n    }\n  }\n"): typeof import('./graphql').CreatePostDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation UpdatePost($id: ID!, $data: UpdatePostInput!) {\n    updatePost(id: $id, data: $data) {\n      post {\n        ...PostFields\n      }\n    }\n  }\n"): typeof import('./graphql').UpdatePostDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  mutation DeletePost($id: ID!) {\n    deletePost(id: $id) {\n      count\n    }\n  }\n"): typeof import('./graphql').DeletePostDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  subscription PostAdded {\n    postAdded {\n      ...PostFields\n    }\n  }\n"): typeof import('./graphql').PostAddedDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query UserProfile($id: ID!, $first: Int!, $after: String) {\n    user(id: $id) {\n      id\n      name\n      createdAt\n      posts(first: $first, after: $after, where: { published: { equals: true } }, orderBy: [{ createdAt: desc }]) {\n        edges {\n          node {\n            ...PostFields\n          }\n        }\n        pageInfo {\n          ...PageInfoFields\n        }\n      }\n    }\n  }\n"): typeof import('./graphql').UserProfileDocument;


export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}
