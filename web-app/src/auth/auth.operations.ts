import { graphql } from '../graphql/generated'

export const VIEWER_FIELDS = graphql(`
  fragment ViewerFields on User {
    id
    name
    email
    age
    createdAt
  }
`)

export const ME = graphql(`
  query Me {
    me {
      ...ViewerFields
    }
  }
`)

export const SIGNUP = graphql(`
  mutation Signup($data: SignupUserInput!) {
    signup(data: $data) {
      user {
        id
      }
    }
  }
`)

export const LOGIN = graphql(`
  mutation Login($data: LoginUserInput!) {
    login(data: $data) {
      user {
        ...ViewerFields
      }
    }
  }
`)

export const LOGOUT = graphql(`
  mutation Logout {
    logout
  }
`)

export const FORGOT_PASSWORD = graphql(`
  mutation ForgotPassword($data: ForgotPasswordInput!) {
    forgotPassword(data: $data)
  }
`)

export const RESET_PASSWORD = graphql(`
  mutation ResetPassword($data: ResetPasswordInput!) {
    resetPassword(data: $data)
  }
`)
