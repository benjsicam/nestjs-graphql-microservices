import { graphql } from '../graphql/generated'

export const UPDATE_PROFILE = graphql(`
  mutation UpdateProfile($data: UpdateProfileInput!) {
    updateProfile(data: $data) {
      user {
        ...ViewerFields
      }
    }
  }
`)

export const UPDATE_EMAIL = graphql(`
  mutation UpdateEmail($data: UpdateEmailInput!) {
    updateEmail(data: $data) {
      user {
        ...ViewerFields
      }
    }
  }
`)

export const UPDATE_PASSWORD = graphql(`
  mutation UpdatePassword($data: UpdatePasswordInput!) {
    updatePassword(data: $data) {
      user {
        ...ViewerFields
      }
    }
  }
`)

export const DELETE_ACCOUNT = graphql(`
  mutation DeleteAccount {
    deleteAccount {
      count
    }
  }
`)
