import { Observable } from 'rxjs'

export interface ISendMailInput {
  template: string
  to: string
  /** The template's data, as JSON */
  data: Buffer
}

export interface IMailerService {
  send(input: ISendMailInput): Observable<{ isSent: boolean }>
}
