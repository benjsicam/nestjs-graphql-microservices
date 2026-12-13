import { afterEach, describe, expect, it, vi } from 'vitest'

import { InterceptingCall, Metadata } from '@grpc/grpc-js'

import { requestContext } from '../logging/request-context'
import { DEFAULT_TIMEOUT_MS, deadlineInterceptor, grpcChannelOptions, grpcTimeout, requestIdInterceptor } from './client-options'

// A call that records what the interceptor passes on
const nextCall = () => {
  const call = { start: vi.fn(), sendMessageWithContext: vi.fn(), startRead: vi.fn(), halfClose: vi.fn(), cancelWithStatus: vi.fn(), getPeer: vi.fn() }
  const next = vi.fn().mockReturnValue(call)

  return { call, next }
}

describe('gRPC client options', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('sends the request id in the metadata', () => {
    const { call, next } = nextCall()
    const metadata = new Metadata()

    requestContext.run({ requestId: 'req-1' }, () => (requestIdInterceptor({} as any, next) as InterceptingCall).start(metadata, {}))

    expect(call.start).toHaveBeenCalledWith(metadata, expect.anything())
    expect(metadata.get('x-request-id')).toEqual(['req-1'])
  })

  it('sends no request id outside of a request', () => {
    const { call, next } = nextCall()
    const metadata = new Metadata()

    ;(requestIdInterceptor({} as any, next) as InterceptingCall).start(metadata, {})

    expect(call.start).toHaveBeenCalled()
    expect(metadata.get('x-request-id')).toEqual([])
  })

  it('gives a call a deadline, unless it has one', () => {
    vi.useFakeTimers({ now: 1_000 })

    const { next } = nextCall()

    deadlineInterceptor(500)({ method_definition: {} } as any, next)
    deadlineInterceptor(500)({ deadline: 42 } as any, next)

    expect(next.mock.calls[0][0]).toMatchObject({ deadline: 1_500 })
    expect(next.mock.calls[1][0]).toMatchObject({ deadline: 42 })
  })

  it.each([
    [undefined, DEFAULT_TIMEOUT_MS],
    ['', DEFAULT_TIMEOUT_MS],
    ['abc', DEFAULT_TIMEOUT_MS],
    ['-1', DEFAULT_TIMEOUT_MS],
    ['2500', 2500]
  ])('reads GRPC_TIMEOUT_MS %p as %s', (value, timeout) => {
    expect(grpcTimeout(value)).toBe(timeout)
  })

  it('puts both interceptors in the channel options', () => {
    expect(grpcChannelOptions('100')).toEqual({ interceptors: [requestIdInterceptor, expect.any(Function)] })
  })
})
