import type { Answer, AskInput, Capabilities, DocumentResult, SpeakInput, Transcript } from '../shared/assistant'
import type { Language } from '../shared/workflow'
import { waitForCaseSession } from './cases'

export const localCapabilities: Capabilities = { questions: false, documents: false, recognition: false, playback: false }

export class CloudError extends Error {
  constructor(readonly code: string, readonly retryAfter?: number) { super(code) }
}

export async function capabilities(signal: AbortSignal): Promise<Capabilities> {
  const response = await fetch('/api/capabilities', { cache: 'no-store', signal })
  if (!response.ok) throw new CloudError('provider_unavailable')
  return await response.json() as Capabilities
}

async function request(path: string, body: BodyInit, type: string, signal: AbortSignal, extra?: Record<string, string>) {
  await waitForCaseSession()
  const response = await fetch(`/api/${path}`, {
    method: 'POST', body, signal, cache: 'no-store',
    headers: { 'Content-Type': type, 'X-Jan-Request': '1', ...extra },
  })
  if (!response.ok) {
    const failure = await response.json().catch(() => ({})) as { error?: string }
    throw new CloudError(failure.error ?? 'provider_unavailable', Number(response.headers.get('Retry-After')) || undefined)
  }
  return response
}

export async function askGemini(input: AskInput, signal: AbortSignal) {
  const response = await request('ai/ask', JSON.stringify(input), 'application/json', signal)
  return await response.json() as Answer
}

export async function readDocument(image: File, language: Language, signal: AbortSignal) {
  const response = await request('ai/document', image, image.type, signal, { 'X-Jan-Language': language, 'X-Document-Consent': 'true' })
  return await response.json() as DocumentResult
}

export async function transcribe(audio: Blob, language: Language, signal: AbortSignal) {
  const response = await request('voice/transcribe', audio, 'audio/wav', signal, { 'X-Jan-Language': language })
  return await response.json() as Transcript
}

export async function synthesize(input: SpeakInput, signal: AbortSignal) {
  const response = await request('voice/speak', JSON.stringify(input), 'application/json', signal)
  return await response.blob()
}
