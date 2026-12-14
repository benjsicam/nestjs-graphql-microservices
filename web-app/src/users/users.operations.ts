import { graphql } from '../graphql/generated'

/** A user, and a page of their published posts, newest first. */
export const USER_PROFILE = graphql(`
  query UserProfile($id: ID!, $first: Int!, $after: String) {
    user(id: $id) {
      id
      name
      createdAt
      posts(first: $first, after: $after, where: { published: { equals: true } }, orderBy: [{ createdAt: desc }]) {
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
`)
