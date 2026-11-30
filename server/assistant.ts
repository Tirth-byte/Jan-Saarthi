import express from 'express'
import type { Request, RequestHandler, Response } from 'express'
import { askInput, documentResult, imageTypes, maxAudioBytes, maxImageBytes, speakInput, transcriptResult } from '../shared/assistant.js'
import type { Answer, AskInput, DocumentResult } from '../shared/assistant.js'
import { localizedLossReporting } from '../shared/procedure.js'
import { guidedReferral, reviewedAnswer } from '../shared/guidance.js'
import { language, sources } from '../shared/workflow.js'
import type { Language } from '../shared/workflow.js'
import { documentImage, isRecording } from './media.js'
import { makeGemini } from './providers/gemini.js'
import type { AnswerDraft, Gemini } from './providers/gemini.js'
import { makeSarvam } from './providers/sarvam.js'
import type { Sarvam } from './providers/sarvam.js'
import { ProviderError, providerError } from './providers/errors.js'
import { sessionKey } from './store.js'
import type { openStore } from './store.js'

export type Providers = { gemini?: Gemini; sarvam?: Sarvam }
export type Limits = { sessionPerMinute: number; ipPerMinute: number; daily: number; concurrency: number; timeoutMs: number }

function configuredLimit(name: string, fallback: number) {
  const value = Number(process.env[name])
  return Number.isSafeInteger(value) && value > 0 ? Math.min(value, 10000) : fallback
}

export function configuredProviders(): Providers {
  const env = process.env
  const gemini = env.GEMINI_API_KEY?.trim()
  const sarvam = env.SARVAM_API_KEY?.trim()
  return {
    gemini: gemini ? makeGemini(gemini, env.GEMINI_MODEL?.trim() || undefined) : undefined,
    sarvam: sarvam ? makeSarvam(sarvam, env.SARVAM_STT_MODEL?.trim() || undefined, env.SARVAM_SPEAKER?.trim() || undefined, env.SARVAM_TTS_MODEL?.trim() || undefined) : undefined,
  }
}

const regulatedSubject = /government|yojana|pmfby|\bscheme\b|\blaw\b|\brbi\b|aadhaar|passport|subsidy|સરકાર|યોજના|સબસિડી|આધાર|પાસપોર્ટ|मंत्रालय|सरकार|योजना|सब्सिडी|आधार|पासपोर्ट/u
const regulatedDetail = /eligib|beneficiar|deadline|\b(?:apply|application|mandatory|guarantee|guaranteed|approve[ds]?|approval|required|qualify)\b|પાત્રતા|અરજી|મંજૂર|સમયમર્યાદા|ફરજિયાત|લાયક|पात्रता|आवेदन|अनिवार्य|मंज़ूर|समय.?सीमा|हकदार/u
const insuranceLanguage = /pmfby|insur|વીમ|बीमा/u
const inundationLanguage = /waterlog|inundat|પાણી ભર|જળભરાવ|जलभराव|पानी भर/iu
const webLink = /https?:\/\/|www\.|\b[a-z\d-]+\.(?:gov\.in|co\.in|in|com|org|net)\b/iu
const referral = [
  'આ પ્રશ્ન માટે મારી પાસે ચકાસેલી સત્તાવાર માહિતી નથી. સરકારી સહાય માટે સંબંધિત વિભાગ અથવા જિલ્લા કચેરીમાં પૂછો. બેંકના તમારા ખાતા વિશે ખાતરી કરવા સત્તાવાર એપ અથવા શાખાનો ઉપયોગ કરો.',
  'इस सवाल के लिए मेरे पास सत्यापित आधिकारिक जानकारी नहीं है। सरकारी सहायता के लिए संबंधित विभाग या जिला कार्यालय से पूछें। अपने बैंक खाते की जानकारी आधिकारिक ऐप या शाखा से लें।',
]

export function groundedAnswer(input: AskInput, draft: AnswerDraft): Answer {
  const index = input.language === 'gu' ? 0 : 1
  const context = [input.question, ...input.history.map(turn => turn.question)].join(' ')
  if (draft.topic === 'local_insured_inundation' && insuranceLanguage.test(context.toLowerCase()) && inundationLanguage.test(context)) {
    return { kind: 'verified', text: localizedLossReporting[index], sources, next: 'crop' }
  }
  const regulated = (text: string) => regulatedSubject.test(text.toLowerCase()) && regulatedDetail.test(text.toLowerCase())
  if (draft.topic === 'general' && draft.answer && !regulated(input.question) &&
      !regulated(draft.answer) && !webLink.test(draft.answer) && !/\p{Nd}{5,}/u.test(draft.answer)) {
    return { kind: 'general', text: draft.answer, sources: [] }
  }
  const targeted = guidedReferral(input.question, input.language)
  if (targeted) return targeted
  return { kind: 'referral', text: referral[index], sources: [] }
}

export function cleanDocument(result: DocumentResult, locale: Language): DocumentResult {
  const normalized = (value: string) => value.normalize('NFC').replace(/\s+/gu, ' ').trim()
  const aiInstruction = /(?:system (?:prompt|message)|ignore (?:all|previous)|assistant instructions?|developer message)/iu
  const extractedText = result.extractedText.split('\n').filter(line => !aiInstruction.test(line) && !webLink.test(line)).join('\n')
  const legible = normalized(extractedText)
  if (result.readability === 'unreadable' || !legible) {
    return { readability: 'unreadable', type: '', purpose: '', extractedText: '', dates: [], amounts: [], actions: [], explanation: '', uncertainty: [] }
  }
  const matching = (values: string[]) => [...new Set(values)].filter(value => legible.includes(normalized(value)))
  const unsafe = (value: string) => aiInstruction.test(value) || webLink.test(value) ||
    /\b(?:pay now|call now|click here|pay to|send money|otp)\b|હમણાં ચૂકવો|अभी भुगतान करें|तुरंत पैसे भेज/u.test(value.toLowerCase())
  const explanation = unsafe(result.explanation)
    ? locale === 'gu' ? 'વાંચી શકાયેલી માહિતી નીચેની યાદીમાં છે. દસ્તાવેજની વિગતો સત્તાવાર રીતે ચકાસો.'
      : 'पढ़ी गई जानकारी सूची में है। दस्तावेज़ की जानकारी आधिकारिक माध्यम से जाँचें।'
    : result.explanation
  return {
    ...result, extractedText, explanation,
    type: unsafe(result.type) ? '' : result.type,
    purpose: unsafe(result.purpose) ? '' : result.purpose,
    uncertainty: result.uncertainty.filter(value => !unsafe(value)),
    dates: matching(result.dates), amounts: matching(result.amounts), actions: matching(result.actions),
  }
}

export function assistantRoutes(store: ReturnType<typeof openStore>, ownerOf: (req: Request) => string | undefined,
  providers: Providers, overrides: Partial<Limits> = {}) {
  const router = express.Router()
  const limits: Limits = {
    sessionPerMinute: 12, ipPerMinute: 60, daily: configuredLimit('AI_DAILY_REQUEST_LIMIT', 200),
    concurrency: 4, timeoutMs: 16000, ...overrides,
  }
  let active = 0
  router.get('/capabilities', (_, res) => res.json({
    questions: !!providers.gemini, documents: !!providers.gemini,
    recognition: !!providers.sarvam, playback: !!providers.sarvam,
  }))

  function access(provider?: keyof Providers): RequestHandler {
    return (req, res, next) => {
      const owner = ownerOf(req)
      if (!owner || req.get('X-Jan-Request') !== '1') { res.status(401).json({ error: 'session_required' }); return }
      if (provider && !providers[provider]) { res.status(503).json({ error: 'not_configured' }); return }
      res.locals.owner = owner
      next()
    }
  }

  async function run(req: Request, res: Response, work: (signal: AbortSignal) => Promise<void>) {
    if (active >= limits.concurrency) {
      res.set('Retry-After', '5').status(429).json({ error: 'rate_limited' })
      return
    }
    const owner = String(res.locals.owner)
    const ip = sessionKey(`jan-rate:${req.ip ?? req.socket.remoteAddress ?? 'unknown'}`)
    const retry = store.reserveProviderRequest(owner, ip, limits)
    if (retry) {
      res.set('Retry-After', String(retry)).status(429).json({ error: 'rate_limited' })
      return
    }
    active += 1
    const client = new AbortController()
    const signal = AbortSignal.any([client.signal, AbortSignal.timeout(limits.timeoutMs)])
    const disconnect = () => { if (!res.writableEnded) client.abort() }
    res.on('close', disconnect)
    let rejectAbort: (() => void) | undefined
    const abort = new Promise<never>((_, reject) => {
      rejectAbort = () => reject(new ProviderError('provider_timeout'))
      signal.addEventListener('abort', rejectAbort, { once: true })
    })
    try {
      await Promise.race([work(signal), abort])
    } catch (error) {
      if (client.signal.aborted || res.writableEnded) return
      const { code } = providerError(error, signal)
      const status = code === 'provider_timeout' ? 504 : code === 'provider_overloaded' ? 503
        : code === 'provider_busy' ? 429 : code === 'no_transcript' ? 422 : 502
      if (status === 429) res.set('Retry-After', '30')
      if (status === 503) res.set('Retry-After', '5')
      res.status(status).json({ error: code })
    } finally {
      if (rejectAbort) signal.removeEventListener('abort', rejectAbort)
      res.off('close', disconnect)
      active -= 1
    }
  }

  router.post('/ai/ask', access(), async (req, res) => {
    const input = askInput.safeParse(req.body)
    if (!input.success) { res.status(400).json({ error: 'invalid_question' }); return }
    const guide = reviewedAnswer(input.data.question, input.data.language)
    if (guide) { res.json(guide); return }
    const gemini = providers.gemini
    if (!gemini) { res.status(503).json({ error: 'not_configured' }); return }
    await run(req, res, async signal => {
      const draft = await gemini.ask(input.data, signal)
      signal.throwIfAborted()
      res.json(groundedAnswer(input.data, draft))
    })
  })

  router.post('/ai/document', access('gemini'), (req, res, next) => {
    if (req.get('X-Document-Consent') !== 'true') { res.status(403).json({ error: 'consent_required' }); return }
    if (!imageTypes.some(type => req.get('Content-Type') === type)) {
      res.status(415).json({ error: 'invalid_image' }); return
    }
    next()
  }, express.raw({ type: [...imageTypes], limit: maxImageBytes, inflate: false }), async (req, res) => {
    const locale = language.safeParse(req.get('X-Jan-Language'))
    if (!locale.success || !Buffer.isBuffer(req.body)) { res.status(400).json({ error: 'invalid_image' }); return }
    await run(req, res, async signal => {
      const image = await documentImage(req.body, req.get('Content-Type'))
      signal.throwIfAborted()
      if (!image) { res.status(400).json({ error: 'invalid_image' }); return }
      const result = documentResult.parse(await providers.gemini!.document(image, locale.data, signal))
      signal.throwIfAborted()
      res.json(cleanDocument(result, locale.data))
    })
  })

  router.post('/voice/transcribe', access('sarvam'), express.raw({ type: 'audio/wav', limit: maxAudioBytes, inflate: false }), async (req, res) => {
    const locale = language.safeParse(req.get('X-Jan-Language'))
    if (!locale.success || !isRecording(req.body)) { res.status(400).json({ error: 'invalid_audio' }); return }
    await run(req, res, async signal => {
      const result = transcriptResult.parse(await providers.sarvam!.transcribe(req.body, locale.data, signal))
      signal.throwIfAborted()
      res.json(result)
    })
  })

  router.post('/voice/speak', access('sarvam'), async (req, res) => {
    const input = speakInput.safeParse(req.body)
    if (!input.success) { res.status(400).json({ error: 'invalid_text' }); return }
    await run(req, res, async signal => {
      const audio = await providers.sarvam!.speak(input.data, signal)
      signal.throwIfAborted()
      res.type('audio/wav').send(audio)
    })
  })
  return router
}
