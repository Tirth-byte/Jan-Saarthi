import { z } from 'zod'
import { maxQuestion } from '../../shared/assistant.js'
import type { SpeakInput, Transcript } from '../../shared/assistant.js'
import type { Language } from '../../shared/workflow.js'
import { ProviderError, providerError } from './errors.js'

export interface Sarvam {
  transcribe(audio: Buffer, language: Language, signal: AbortSignal): Promise<Transcript>
  speak(input: SpeakInput, signal: AbortSignal): Promise<Buffer>
}

const locale = { gu: 'gu-IN', hi: 'hi-IN' }
const transcript = z.object({ transcript: z.string().max(maxQuestion), language_code: z.string().max(24).nullish() })
const synthesis = z.object({ audios: z.tuple([z.base64().max(6 * 1024 * 1024)]) })

export function makeSarvam(key: string, model = 'saaras:v3', voice = 'kavya_hi_conversational', ttsModel = 'bulbul:v4-flash'): Sarvam {
  async function send(path: string, signal: AbortSignal, body: FormData | string) {
    try {
      const response = await fetch(`https://api.sarvam.ai/${path}`, {
        method: 'POST', body, signal, redirect: 'error',
        headers: { 'api-subscription-key': key, ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}) },
      })
      if (response.status === 429) throw new ProviderError('provider_busy')
      if (!response.ok) throw new ProviderError('provider_unavailable')
      return await response.json() as unknown
    } catch (error) {
      throw providerError(error, signal)
    }
  }

  return {
    async transcribe(audio, language, signal) {
      const form = new FormData()
      form.set('file', new Blob([new Uint8Array(audio)], { type: 'audio/wav' }), 'speech.wav')
      form.set('model', model)
      form.set('mode', 'codemix')
      form.set('language_code', model === 'saaras:v3' ? locale[language] : 'unknown')
      const result = transcript.safeParse(await send('speech-to-text', signal, form))
      if (!result.success) throw new ProviderError('invalid_provider_response')
      const text = result.data.transcript.trim()
      if (!text) throw new ProviderError('no_transcript')
      return { text, language: result.data.language_code || null }
    },
    async speak(input, signal) {
      const result = synthesis.safeParse(await send('text-to-speech', signal, JSON.stringify({
        text: input.text, language_code: locale[input.language], model: ttsModel,
        speaker: voice, output_audio_codec: 'wav', speech_sample_rate: 22050,
      })))
      if (!result.success) throw new ProviderError('invalid_provider_response')
      const audio = Buffer.from(result.data.audios[0], 'base64')
      if (audio.length < 44 || audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') {
        throw new ProviderError('invalid_provider_response')
      }
      return audio
    },
  }
}
