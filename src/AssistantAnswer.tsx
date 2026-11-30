import { useEffect, useRef, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { maxQuestion, maxTurns } from '../shared/assistant'
import type { Answer, AskInput } from '../shared/assistant'
import type { Language } from '../shared/workflow'
import type { Translate } from './Guide'
import { askGemini, CloudError } from './cloud'

type Result = { question: string; answer: Answer; language: Language }
type FailureMessage = 'aiBusy' | 'aiFailed' | 'aiTimeout' | 'connectionRejected'

export function useAssistant() {
  const [result, setResult] = useState<Result>()
  const [pending, setPending] = useState<string>()
  const [failure, setFailure] = useState<{ question: string; message: FailureMessage; retryAt: number }>()
  const [retryReady, setRetryReady] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const history = useRef<AskInput['history']>([])
  const request = useRef<AbortController | undefined>(undefined)

  function reset() {
    request.current?.abort()
    request.current = undefined
    clearTimeout(timer.current)
    history.current = []
    setResult(undefined)
    setPending(undefined)
    setFailure(undefined)
    setRetryReady(false)
  }

  async function ask(question: string, language: Language, speak: (text: string, language: Language) => void) {
    if (request.current) return
    question = question.slice(0, maxQuestion)
    const controller = new AbortController()
    request.current = controller
    setPending(question)
    setFailure(undefined)
    clearTimeout(timer.current)
    setRetryReady(false)
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(22000)])
      const answer = await askGemini({ question, language, history: history.current }, signal)
      if (controller.signal.aborted) return
      history.current = [...history.current, { question, answer: answer.text }].slice(-maxTurns)
      setResult({ question, answer, language })
      speak(answer.text, language)
    } catch (error) {
      if (controller.signal.aborted) return
      const code = error instanceof CloudError ? error.code : error instanceof Error ? error.name : ''
      const message: FailureMessage = ['rate_limited', 'provider_busy', 'provider_overloaded'].includes(code) ? 'aiBusy'
        : ['provider_timeout', 'TimeoutError'].includes(code) ? 'aiTimeout'
          : ['bad_origin', 'session_required'].includes(code) ? 'connectionRejected' : 'aiFailed'
      const seconds = message === 'aiBusy' && error instanceof CloudError ? (error.retryAfter ?? 10) : 0
      setFailure({ question, message, retryAt: Date.now() + seconds * 1000 })
      if (seconds) timer.current = setTimeout(() => setRetryReady(true), seconds * 1000)
    } finally {
      if (request.current === controller) {
        request.current = undefined
        setPending(undefined)
      }
    }
  }

  function showAnswer(question: string, answer: Answer, language: Language) {
    clearTimeout(timer.current)
    setFailure(undefined)
    setResult({ question, answer, language })
    if (answer.kind !== 'welcome') history.current = [...history.current, { question, answer: answer.text }].slice(-maxTurns)
  }

  return { result, pending, failure, retryReady, reset, ask, showAnswer }
}

export function AssistantAnswer({ result, pending, failure, retryReady, t, replay, slower, retry, startCrop }: {
  result?: Result; pending?: string; failure?: ReturnType<typeof useAssistant>['failure']; retryReady: boolean; t: Translate
  replay: () => void; slower: () => void; retry: (text: string) => void; startCrop: () => void
}) {
  const card = useRef<HTMLElement>(null)
  useEffect(() => {
    if (result || failure) card.current?.scrollIntoView({ block: 'nearest' })
  }, [result, failure])

  if (!result && !pending && !failure) return null
  return <section ref={card} className="panel section-panel assistant-result" aria-label={t('assistantTitle')} aria-busy={!!pending}>
    <p className="hint">{t('hearing')}</p>
    <p className="confirmed-value">{pending ?? failure?.question ?? result?.question}</p>
    {pending ? null : failure ? <>
      <p role="alert">{t(failure.message)}</p>
      <button className="button secondary" disabled={!retryReady && failure.retryAt > Date.now()} onClick={() => retry(failure.question)}>{t('retry')}</button>
    </> : result && <>
      <h2>{t(result.answer.kind === 'verified' ? 'verifiedAnswer' : result.answer.kind === 'general' ? 'generalAnswer'
        : result.answer.kind === 'welcome' ? 'assistantTitle' : 'referralAnswer')}</h2>
      <p aria-live="polite">{result.answer.text}</p>
      <div className="button-row">
        <button className="text-button" onClick={replay}><Volume2 size={17} />{t('repeat')}</button>
        <button className="text-button" onClick={slower}>{t('slowPlayback')}</button>
      </div>
      {result.answer.sources.length > 0 && <div className="answer-sources">
        <p className="hint">{t('official')}</p>
        <ul>{result.answer.sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a></li>)}</ul>
      </div>}
      {result.answer.next === 'crop' && <button className="button secondary" onClick={startCrop}>{t('crop')}</button>}
    </>}
  </section>
}
