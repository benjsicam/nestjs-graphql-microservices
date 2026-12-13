import { Response } from 'supertest'

/** The Set-Cookie headers of a response, as a list (empty when there are none). */
export const setCookies = (response: Response): string[] => response.get('Set-Cookie') ?? []
