import { randomBytes } from 'crypto'

import { compare, hash } from 'bcryptjs'

import { isEmpty } from 'lodash'
import { Injectable } from '@nestjs/common'

import { userInputError, ERROR_MESSAGES } from '../graphql/errors'
import { MAX_PASSWORD_BYTES } from '../graphql/input-limits'

@Injectable()
export class PasswordUtils {
  private dummy?: Promise<string>

  /**
   * A hash of a random password, made once, to compare a password against when there is no account, so that the
   * comparison takes as long as for a real one
   */
  dummyHash(): Promise<string> {
    this.dummy ??= hash(randomBytes(16).toString('hex'), 10)

    return this.dummy
  }

  async compare(password: string, hash: string): Promise<boolean> {
    return compare(password, hash)
  }

  async hash(password: string): Promise<string> {
    if (isEmpty(password) || [...password].length < 8) {
      throw userInputError(ERROR_MESSAGES.PASSWORD_TOO_SHORT)
    }

    // bcrypt reads 72 bytes at most: a longer password is refused, rather than cut short silently
    if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
      throw userInputError(ERROR_MESSAGES.PASSWORD_TOO_LONG)
    }

    return hash(password, 10)
  }
}
