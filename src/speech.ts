import { useCallback, useEffect, useRef, useState } from 'react'
import type { Language } from '../shared/workflow'
import type { CopyKey } from './copy'
import { CloudError, synthesize, transcribe } from './cloud'
import { canRecord, capture, encodeWav } from './recording'
import { maxSpeech } from '../shared/assistant'

type VoiceState = 'ready' | 'listening' | 'processing' | 'speaking' | 'voicePreparing' | 'micPreparing'
interface Recognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onstart: (() => void) | null
  onend: (() => void) | null
  onerror: ((event: { error: string }) => void) | null
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  start(): void
  abort(): void
}
type RecognitionConstructor = new () => Recognition

export interface SpeechAdapter {
  recognize(): Recognition | undefined
  voices(): SpeechSynthesisVoice[]
  speak(message: SpeechSynthesisUtterance): void
  cancel(): void
}

const browserSpeech: SpeechAdapter = {
  recognize() {
    const browser = window as typeof window & { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor }
    const Engine = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
    return Engine ? new Engine() : undefined
  },
  voices: () => window.speechSynthesis?.getVoices() ?? [],
  speak: message => window.speechSynthesis?.speak(message),
  cancel: () => window.speechSynthesis?.cancel(),
}

type Source = 'sarvam' | 'browser'
type OnText = (text: string, source: Source, detected?: string | null) => void
type RemotePlayback = { player: HTMLAudioElement; url: string }

export function useSpeech(onlineSpeech: { recognition: boolean; playback: boolean }, adapter = browserSpeech) {
  const [state, setState] = useState<VoiceState>('ready')
  const [notice, setNotice] = useState<CopyKey>()
  const [source, setSource] = useState<Source>()
  const [browserOption, setBrowserOption] = useState(false)
  const remote = useRef<AbortController | undefined>(undefined)
  const finishRecording = useRef<(() => void) | undefined>(undefined)
  const audio = useRef<RemotePlayback | undefined>(undefined)
  const audioCache = useRef(new Map<string, Blob>())
  const playingKey = useRef<string | undefined>(undefined)
  const active = useRef<Recognition | undefined>(undefined)
  const playback = useRef<SpeechSynthesisUtterance | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const failures = useRef(0)
  const slower = useRef(false)
  const last = useRef<{ text: string; language: Language } | undefined>(undefined)

  const dispose = useCallback(() => {
    remote.current?.abort()
    remote.current = undefined
    finishRecording.current = undefined
    playingKey.current = undefined
    if (audio.current) {
      audio.current.player.pause()
      URL.revokeObjectURL(audio.current.url)
      audio.current = undefined
    }
    clearTimeout(timer.current)
    const listening = active.current
    active.current = undefined
    listening?.abort()
    playback.current = undefined
    adapter.cancel()
  }, [adapter])

  const stop = useCallback(() => {
    dispose()
    setState('ready')
    setSource(undefined)
  }, [dispose])

  useEffect(() => {
    const warmVoices = () => adapter.voices()
    warmVoices()
    window.speechSynthesis?.addEventListener('voiceschanged', warmVoices)
    return () => {
      window.speechSynthesis?.removeEventListener('voiceschanged', warmVoices)
      dispose()
    }
  }, [adapter, dispose])

  function speakBrowser(text: string, language: Language) {
    const voice = adapter.voices().find(item => item.lang.toLowerCase().split(/[-_]/)[0] === language && (navigator.onLine || item.localService))
    if (!voice || !('SpeechSynthesisUtterance' in window)) {
      setNotice('noSpeech')
      return
    }
    const message = new SpeechSynthesisUtterance(text)
    message.voice = voice
    message.lang = voice.lang
    message.rate = slower.current ? 0.72 : 0.9
    playback.current = message
    message.onstart = () => {
      if (playback.current === message) {
        setSource('browser')
        setState('speaking')
      }
    }
    message.onend = () => {
      if (playback.current === message) stop()
    }
    message.onerror = () => {
      if (playback.current !== message) return
      stop()
      setNotice('noSpeech')
    }
    try {
      adapter.speak(message)
    } catch {
      stop()
      setNotice('noSpeech')
    }
  }

  function speak(text: string, language: Language) {
    const key = language + ':' + text
    if (playingKey.current === key && !audio.current) return
    stop()
    last.current = { text, language }
    setNotice(undefined)
    if (!onlineSpeech.playback || !navigator.onLine || text.length > maxSpeech) {
      speakBrowser(text, language)
      return
    }

    const controller = new AbortController()
    remote.current = controller
    playingKey.current = key
    setSource('sarvam')
    setState('voicePreparing')
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(19000)])
    void (async () => {
      try {
        const blob = audioCache.current.get(key) ?? await synthesize({ text, language }, signal)
        if (controller.signal.aborted) return
        if (!audioCache.current.has(key) && audioCache.current.size >= 4) {
          const oldest = audioCache.current.keys().next().value
          if (oldest !== undefined) audioCache.current.delete(oldest)
        }
        audioCache.current.set(key, blob)
        const url = URL.createObjectURL(blob)
        const player = new Audio(url)
        audio.current = { url, player }
        player.playbackRate = slower.current ? 0.75 : 1
        player.onended = () => { if (audio.current?.player === player) stop() }
        player.onerror = () => {
          if (audio.current?.player !== player) return
          stop()
          speakBrowser(text, language)
        }
        await player.play()
        if (!controller.signal.aborted) setState('speaking')
      } catch {
        if (controller.signal.aborted) return
        stop()
        speakBrowser(text, language)
      }
    })()
  }

  function listenBrowser(language: Language, onText: OnText, fallback: () => void) {
    stop()
    setNotice(undefined)
    setBrowserOption(false)
    const engine = adapter.recognize()
    if (!engine || !navigator.onLine || !window.isSecureContext) {
      setNotice(engine && !navigator.onLine ? 'voiceNetwork' : 'unavailable')
      fallback()
      return
    }
    active.current = engine
    engine.lang = language === 'gu' ? 'gu-IN' : 'hi-IN'
    engine.continuous = false
    engine.interimResults = false
    engine.maxAlternatives = 1
    const fail = (key: CopyKey, count = false) => {
      if (active.current !== engine) return
      stop()
      if (count) failures.current += 1
      setNotice(count && failures.current >= 2 ? 'voiceRepeated' : key)
      if (!count || failures.current >= 2) fallback()
    }
    engine.onstart = () => {
      if (active.current === engine) {
        setSource('browser')
        setState('listening')
      }
    }
    engine.onerror = ({ error }) => {
      if (error === 'not-allowed' || error === 'service-not-allowed') fail('permission')
      else if (error === 'network' || error === 'language-not-supported' || error === 'audio-capture') fail('voiceNetwork')
      else fail('voiceFailed', true)
    }
    engine.onend = () => fail('voiceFailed', true)
    engine.onresult = ({ results }) => {
      if (active.current !== engine) return
      const text = results[0]?.[0]?.transcript.trim()
      if (!text) return fail('voiceFailed', true)
      clearTimeout(timer.current)
      active.current = undefined
      failures.current = 0
      setState('processing')
      timer.current = setTimeout(() => {
        setState('ready')
        setSource(undefined)
        onText(text, 'browser')
      }, 180)
    }
    try {
      engine.start()
      timer.current = setTimeout(() => fail('voiceFailed', true), 18000)
    } catch {
      fail('voiceNetwork')
    }
  }

  function listen(language: Language, onText: OnText, fallback: () => void, browserOnly = false) {
    if (browserOnly || !onlineSpeech.recognition || !navigator.onLine || !canRecord()) {
      listenBrowser(language, onText, fallback)
      return
    }
    stop()
    setNotice(undefined)
    setBrowserOption(false)
    const controller = new AbortController()
    remote.current = controller
    setSource('sarvam')
    setState('micPreparing')
    void (async () => {
      try {
        const recording = await capture(controller.signal, finish => {
          finishRecording.current = finish
          setState('listening')
        })
        finishRecording.current = undefined
        if (controller.signal.aborted) return
        setState('processing')
        const audio = await encodeWav(recording)
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(19000)])
        const result = await transcribe(audio, language, signal)
        if (controller.signal.aborted) return
        stop()
        onText(result.text, 'sarvam', result.language)
      } catch (error) {
        if (controller.signal.aborted) return
        stop()
        const permission = error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name)
        const silent = error instanceof Error && error.message === 'silent_recording'
        const code = error instanceof CloudError ? error.code : error instanceof Error ? error.name : ''
        const failure: CopyKey = permission ? 'permission' : silent || code === 'no_transcript' ? 'voiceFailed'
          : ['provider_timeout', 'TimeoutError'].includes(code) ? 'voiceTimeout'
            : ['bad_origin', 'session_required'].includes(code) ? 'connectionRejected'
              : ['rate_limited', 'provider_busy', 'provider_overloaded'].includes(code) ? 'aiBusy' : 'voiceNetwork'
        setNotice(failure)
        setBrowserOption(!permission)
        fallback()
      }
    })()
  }

  return {
    state, notice, source, browserOption, listen, speak, stop,
    interrupt() {
      if (finishRecording.current && state === 'listening') finishRecording.current()
      else stop()
    },
    clearNotice: () => { setNotice(undefined); setBrowserOption(false) },
    clearReplay: () => { last.current = undefined },
    repeat(slow?: boolean) {
      if (slow) slower.current = true
      if (last.current) speak(last.current.text, last.current.language)
    },
  }
}
