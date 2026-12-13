/*
 * -------------------------------------------------------
 * THIS FILE WAS AUTOMATICALLY GENERATED (DO NOT MODIFY)
 * -------------------------------------------------------
 */

/* tslint:disable */
/* eslint-disable */

export enum SortOrder {
    asc = "asc",
    desc = "desc"
}

export enum QueryMode {
    "default" = "default",
    insensitive = "insensitive"
}

export interface CreateCommentInput {
    text: string;
    post: string;
}

export interface UpdateCommentInput {
    text?: Nullable<string>;
}

export interface CommentWhereInput {
    AND?: Nullable<CommentWhereInput[]>;
    OR?: Nullable<CommentWhereInput[]>;
    NOT?: Nullable<CommentWhereInput[]>;
    id?: Nullable<UuidFilter>;
    text?: Nullable<StringFilter>;
    author?: Nullable<UuidFilter>;
    post?: Nullable<UuidFilter>;
    createdAt?: Nullable<DateTimeFilter>;
    updatedAt?: Nullable<DateTimeFilter>;
    version?: Nullable<IntFilter>;
}

export interface CommentOrderByInput {
    id?: Nullable<SortOrder>;
    text?: Nullable<SortOrder>;
    author?: Nullable<SortOrder>;
    post?: Nullable<SortOrder>;
    createdAt?: Nullable<SortOrder>;
    updatedAt?: Nullable<SortOrder>;
    version?: Nullable<SortOrder>;
}

export interface StringFilter {
    equals?: Nullable<string>;
    in?: Nullable<string[]>;
    notIn?: Nullable<string[]>;
    lt?: Nullable<string>;
    lte?: Nullable<string>;
    gt?: Nullable<string>;
    gte?: Nullable<string>;
    contains?: Nullable<string>;
    startsWith?: Nullable<string>;
    endsWith?: Nullable<string>;
    mode?: Nullable<QueryMode>;
    not?: Nullable<NestedStringFilter>;
}

export interface NestedStringFilter {
    equals?: Nullable<string>;
    in?: Nullable<string[]>;
    notIn?: Nullable<string[]>;
    lt?: Nullable<string>;
    lte?: Nullable<string>;
    gt?: Nullable<string>;
    gte?: Nullable<string>;
    contains?: Nullable<string>;
    startsWith?: Nullable<string>;
    endsWith?: Nullable<string>;
    not?: Nullable<NestedStringFilter>;
}

export interface UuidFilter {
    equals?: Nullable<string>;
    in?: Nullable<string[]>;
    notIn?: Nullable<string[]>;
    not?: Nullable<UuidFilter>;
}

export interface IntFilter {
    equals?: Nullable<number>;
    in?: Nullable<number[]>;
    notIn?: Nullable<number[]>;
    lt?: Nullable<number>;
    lte?: Nullable<number>;
    gt?: Nullable<number>;
    gte?: Nullable<number>;
    not?: Nullable<IntFilter>;
}

export interface BoolFilter {
    equals?: Nullable<boolean>;
    not?: Nullable<BoolFilter>;
}

export interface DateTimeFilter {
    equals?: Nullable<DateTime>;
    in?: Nullable<DateTime[]>;
    notIn?: Nullable<DateTime[]>;
    lt?: Nullable<DateTime>;
    lte?: Nullable<DateTime>;
    gt?: Nullable<DateTime>;
    gte?: Nullable<DateTime>;
    not?: Nullable<DateTimeFilter>;
}

export interface CreatePostInput {
    title: string;
    body: string;
    published: boolean;
}

export interface UpdatePostInput {
    title?: Nullable<string>;
    body?: Nullable<string>;
    published?: Nullable<boolean>;
}

export interface PostWhereInput {
    AND?: Nullable<PostWhereInput[]>;
    OR?: Nullable<PostWhereInput[]>;
    NOT?: Nullable<PostWhereInput[]>;
    id?: Nullable<UuidFilter>;
    title?: Nullable<StringFilter>;
    body?: Nullable<StringFilter>;
    published?: Nullable<BoolFilter>;
    author?: Nullable<UuidFilter>;
    createdAt?: Nullable<DateTimeFilter>;
    updatedAt?: Nullable<DateTimeFilter>;
    version?: Nullable<IntFilter>;
}

export interface PostOrderByInput {
    id?: Nullable<SortOrder>;
    title?: Nullable<SortOrder>;
    body?: Nullable<SortOrder>;
    published?: Nullable<SortOrder>;
    author?: Nullable<SortOrder>;
    createdAt?: Nullable<SortOrder>;
    updatedAt?: Nullable<SortOrder>;
    version?: Nullable<SortOrder>;
}

export interface SignupUserInput {
    name: string;
    email: EmailAddress;
    password: string;
    age?: Nullable<UnsignedInt>;
}

export interface LoginUserInput {
    email: EmailAddress;
    password: string;
}

export interface UpdateProfileInput {
    name?: Nullable<string>;
    age?: Nullable<UnsignedInt>;
}

export interface UpdateEmailInput {
    email: EmailAddress;
    currentPassword: string;
}

export interface UpdatePasswordInput {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
}

export interface UserWhereInput {
    AND?: Nullable<UserWhereInput[]>;
    OR?: Nullable<UserWhereInput[]>;
    NOT?: Nullable<UserWhereInput[]>;
    id?: Nullable<UuidFilter>;
    name?: Nullable<StringFilter>;
    email?: Nullable<StringFilter>;
    age?: Nullable<IntFilter>;
    createdAt?: Nullable<DateTimeFilter>;
    updatedAt?: Nullable<DateTimeFilter>;
    version?: Nullable<IntFilter>;
}

export interface UserOrderByInput {
    id?: Nullable<SortOrder>;
    name?: Nullable<SortOrder>;
    email?: Nullable<SortOrder>;
    age?: Nullable<SortOrder>;
    createdAt?: Nullable<SortOrder>;
    updatedAt?: Nullable<SortOrder>;
    version?: Nullable<SortOrder>;
}

export interface IMutation {
    signup(data: SignupUserInput): UserPayload | Promise<UserPayload>;
    login(data: LoginUserInput): UserPayload | Promise<UserPayload>;
    refreshToken(): UserPayload | Promise<UserPayload>;
    logout(): boolean | Promise<boolean>;
    createComment(data: CreateCommentInput): CommentPayload | Promise<CommentPayload>;
    updateComment(id: string, data: UpdateCommentInput): CommentPayload | Promise<CommentPayload>;
    deleteComment(id: string): DeleteCommentPayload | Promise<DeleteCommentPayload>;
    createPost(data: CreatePostInput): PostPayload | Promise<PostPayload>;
    updatePost(id: string, data: UpdatePostInput): PostPayload | Promise<PostPayload>;
    deletePost(id: string): DeletePostPayload | Promise<DeletePostPayload>;
    updateProfile(data: UpdateProfileInput): UserPayload | Promise<UserPayload>;
    updateEmail(data?: Nullable<UpdateEmailInput>): UserPayload | Promise<UserPayload>;
    updatePassword(data?: Nullable<UpdatePasswordInput>): UserPayload | Promise<UserPayload>;
    deleteAccount(): DeleteAccountPayload | Promise<DeleteAccountPayload>;
}

export interface IQuery {
    comments(q?: Nullable<string>, first?: Nullable<number>, last?: Nullable<number>, before?: Nullable<string>, after?: Nullable<string>, where?: Nullable<CommentWhereInput>, orderBy?: Nullable<CommentOrderByInput[]>): Nullable<CommentsConnection> | Promise<Nullable<CommentsConnection>>;
    commentCount(q?: Nullable<string>, where?: Nullable<CommentWhereInput>): number | Promise<number>;
    post(id: string): Post | Promise<Post>;
    posts(q?: Nullable<string>, first?: Nullable<number>, last?: Nullable<number>, before?: Nullable<string>, after?: Nullable<string>, where?: Nullable<PostWhereInput>, orderBy?: Nullable<PostOrderByInput[]>): Nullable<PostsConnection> | Promise<Nullable<PostsConnection>>;
    postCount(q?: Nullable<string>, where?: Nullable<PostWhereInput>): number | Promise<number>;
    myPosts(q?: Nullable<string>, first?: Nullable<number>, last?: Nullable<number>, before?: Nullable<string>, after?: Nullable<string>, where?: Nullable<PostWhereInput>, orderBy?: Nullable<PostOrderByInput[]>): Nullable<PostsConnection> | Promise<Nullable<PostsConnection>>;
    user(id: string): User | Promise<User>;
    users(q?: Nullable<string>, first?: Nullable<number>, last?: Nullable<number>, before?: Nullable<string>, after?: Nullable<string>, where?: Nullable<UserWhereInput>, orderBy?: Nullable<UserOrderByInput[]>): Nullable<UsersConnection> | Promise<Nullable<UsersConnection>>;
    userCount(q?: Nullable<string>, where?: Nullable<UserWhereInput>): number | Promise<number>;
    me(): User | Promise<User>;
}

export interface ISubscription {
    commentAdded(post: string): Comment | Promise<Comment>;
    postAdded(): Post | Promise<Post>;
}

export interface Comment {
    id: string;
    text: string;
    author: User;
    post: Post;
    createdAt: DateTime;
    updatedAt: DateTime;
    version: number;
}

export interface CommentsConnection {
    edges: CommentEdge[];
    pageInfo: PageInfo;
}

export interface CommentEdge {
    node: Comment;
    cursor: string;
}

export interface CommentPayload {
    errors?: Nullable<Nullable<ErrorPayload>[]>;
    comment?: Nullable<Comment>;
}

export interface DeleteCommentPayload {
    errors?: Nullable<Nullable<ErrorPayload>[]>;
    count?: Nullable<number>;
}

export interface ErrorPayload {
    field?: Nullable<string>;
    message?: Nullable<Nullable<string>[]>;
}

export interface PageInfo {
    startCursor: string;
    endCursor: string;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
}

export interface Post {
    id: string;
    title: string;
    body: string;
    published: boolean;
    author: User;
    comments?: Nullable<CommentsConnection>;
    createdAt: DateTime;
    updatedAt: DateTime;
    version: number;
}

export interface PostsConnection {
    edges: PostEdge[];
    pageInfo: PageInfo;
}

export interface PostEdge {
    node: Post;
    cursor: string;
}

export interface PostPayload {
    errors?: Nullable<Nullable<ErrorPayload>[]>;
    post?: Nullable<Post>;
}

export interface DeletePostPayload {
    errors?: Nullable<Nullable<ErrorPayload>[]>;
    count?: Nullable<number>;
}

export interface User {
    id: string;
    name: string;
    email: EmailAddress;
    age?: Nullable<UnsignedInt>;
    posts?: Nullable<PostsConnection>;
    comments?: Nullable<CommentsConnection>;
    createdAt: DateTime;
    updatedAt: DateTime;
    version: number;
}

export interface UsersConnection {
    edges: UserEdge[];
    pageInfo: PageInfo;
}

export interface UserEdge {
    node: User;
    cursor: string;
}

export interface UserPayload {
    errors?: Nullable<Nullable<ErrorPayload>[]>;
    user?: Nullable<User>;
}

export interface DeleteAccountPayload {
    errors?: Nullable<Nullable<ErrorPayload>[]>;
    count?: Nullable<number>;
}

export type DateTime = any;
export type EmailAddress = any;
export type UnsignedInt = any;
type Nullable<T> = T | null;
