import { graphql } from '../graphql/generated'

export const POST_FIELDS = graphql(`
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
`)

/** The published posts, newest first, with an optional search of their titles. */
export const FEED = graphql(`
  query Feed($first: Int!, $after: String, $q: String) {
    posts(first: $first, after: $after, q: $q, where: { published: { equals: true } }, orderBy: [{ createdAt: desc }]) {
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
`)

/** The signed-in user's posts, drafts included, newest first. */
export const MY_POSTS = graphql(`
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
`)

export const POST = graphql(`
  query Post($id: ID!) {
    post(id: $id) {
      ...PostFields
    }
  }
`)

export const CREATE_POST = graphql(`
  mutation CreatePost($data: CreatePostInput!) {
    createPost(data: $data) {
      post {
        ...PostFields
      }
    }
  }
`)

export const UPDATE_POST = graphql(`
  mutation UpdatePost($id: ID!, $data: UpdatePostInput!) {
    updatePost(id: $id, data: $data) {
      post {
        ...PostFields
      }
    }
  }
`)

export const DELETE_POST = graphql(`
  mutation DeletePost($id: ID!) {
    deletePost(id: $id) {
      count
    }
  }
`)

export const POST_ADDED = graphql(`
  subscription PostAdded {
    postAdded {
      ...PostFields
    }
  }
`)
