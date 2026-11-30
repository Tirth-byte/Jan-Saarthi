export class ProviderError extends Error {
  constructor(readonly code: 'provider_unavailable' | 'provider_busy' | 'provider_overloaded' | 'provider_timeout' | 'invalid_provider_response' | 'no_transcript') {
    super(code)
  }
}

export function providerError(error: unknown, signal: AbortSignal): ProviderError {
  if (error instanceof ProviderError) return error
  if (signal.aborted || (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))) {
    return new ProviderError('provider_timeout')
  }
  if (error && typeof error === 'object' && 'status' in error) {
    if (error.status === 504) return new ProviderError('provider_timeout')
    if (error.status === 503) return new ProviderError('provider_overloaded')
    if (error.status === 429) return new ProviderError('provider_busy')
  }
  return new ProviderError('provider_unavailable')
}
