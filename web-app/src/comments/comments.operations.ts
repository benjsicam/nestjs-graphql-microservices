import { graphql } from '../graphql/generated'

export const COMMENT_FIELDS = graphql(`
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
`)

/** A post's comments, oldest first, and how many there are. */
export const POST_COMMENTS = graphql(`
  query PostComments($post: ID!, $first: Int!, $after: String) {
    comments(first: $first, after: $after, where: { post: { equals: $post } }, orderBy: [{ createdAt: asc }]) {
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
`)

export const COMMENT_COUNT = graphql(`
  query CommentCount($post: ID!) {
    commentCount(where: { post: { equals: $post } })
  }
`)

export const CREATE_COMMENT = graphql(`
  mutation CreateComment($data: CreateCommentInput!) {
    createComment(data: $data) {
      comment {
        ...CommentFields
      }
    }
  }
`)

export const UPDATE_COMMENT = graphql(`
  mutation UpdateComment($id: ID!, $data: UpdateCommentInput!) {
    updateComment(id: $id, data: $data) {
      comment {
        ...CommentFields
      }
    }
  }
`)

export const DELETE_COMMENT = graphql(`
  mutation DeleteComment($id: ID!) {
    deleteComment(id: $id) {
      count
    }
  }
`)

export const COMMENT_ADDED = graphql(`
  subscription CommentAdded($post: ID!) {
    commentAdded(post: $post) {
      ...CommentFields
    }
  }
`)
