import { useCallback, useEffect, useRef, useState } from 'react'
import type { Language } from '../shared/workflow'
import type { CopyKey } from './copy'

type VoiceState = 'ready' | 'listening' | 'processing' | 'speaking'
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

export function useSpeech(adapter = browserSpeech) {
  const [state, setState] = useState<VoiceState>('ready')
  const [notice, setNotice] = useState<CopyKey>()
  const active = useRef<Recognition | undefined>(undefined)
  const playback = useRef<SpeechSynthesisUtterance | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const failures = useRef(0)
  const slower = useRef(false)
  const last = useRef<{ text: string; language: Language } | undefined>(undefined)

  const stop = useCallback(() => {
    clearTimeout(timer.current)
    const listening = active.current
    active.current = undefined
    listening?.abort()
    playback.current = undefined
    adapter.cancel()
    setState('ready')
  }, [adapter])

  useEffect(() => {
    const warmVoices = () => adapter.voices()
    warmVoices()
    window.speechSynthesis?.addEventListener('voiceschanged', warmVoices)
    return () => {
      window.speechSynthesis?.removeEventListener('voiceschanged', warmVoices)
      clearTimeout(timer.current)
      const listening = active.current
      active.current = undefined
      listening?.abort()
      playback.current = undefined
      adapter.cancel()
    }
  }, [adapter])

  function speak(text: string, language: Language) {
    stop()
    last.current = { text, language }
    setNotice(undefined)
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
      if (playback.current === message) setState('speaking')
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

  function listen(language: Language, onText: (text: string) => void, fallback: () => void) {
    stop()
    setNotice(undefined)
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
      if (active.current === engine) setState('listening')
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
        onText(text)
      }, 180)
    }
    try {
      engine.start()
      timer.current = setTimeout(() => fail('voiceFailed', true), 18000)
    } catch {
      fail('voiceNetwork')
    }
  }

  return {
    state, notice, listen, speak, stop,
    clearNotice: () => setNotice(undefined),
    repeat(slow?: boolean) {
      if (slow) slower.current = true
      if (last.current) speak(last.current.text, last.current.language)
    },
  }
}
