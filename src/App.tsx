import { maxQuestion } from '../shared/assistant'
import { demoQuestions, reviewedAnswer } from '../shared/guidance'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, CircleHelp, ClipboardList, FolderOpen, Keyboard, LoaderCircle, Mic, Moon, Send, ShieldCheck, Square, Sprout, Sun, Trash2, Volume2, WifiOff } from 'lucide-react'
import { createCase, currentStep, fields, intake, newCase, requiredDocuments, route, transition } from '../shared/workflow'
import type { Case, CaseAction, CreateCase, Field, Intake as Answers, Language, Step } from '../shared/workflow'
import { advice, bankExplanation, caseTitle, copy, early, local, questions, stepDetail, stepTitle } from './copy'
import type { CopyKey } from './copy'
import { Bank } from './Bank'
import type { BankPhase } from './Bank'
import { Guide, PrintGuide } from './Guide'
import { Intake, answerLabel } from './Intake'
import { change, create, remove, sync, useCases } from './cases'
import { intent, mentionedDocument, parseAnswer, understanding, yesNo } from './intents'
import { useSpeech } from './speech'
import { capabilities, localCapabilities } from './cloud'
import { AssistantAnswer, useAssistant } from './AssistantAnswer'
import { LiveDocument } from './LiveDocument'
import { LanguageDropdown } from './LanguageDropdown'

type View = 'home' | 'cases' | 'intake' | 'guide' | 'bank' | 'document'
type DoneConfirmation = { id: string; step: Step; version: number }
const languageKey = 'jan-language'
const themeKey = 'jan-theme'
const wave = [8, 19, 35, 21, 55, 33, 73, 47, 92, 58, 43, 24, 12]

function initialLanguage(): Language {
  try { return localStorage.getItem(languageKey) === 'hi' ? 'hi' : 'gu' } catch { return 'gu' }
}

function initialDarkMode() {
  try { return localStorage.getItem(themeKey) === 'dark' } catch { return false }
}

function VoiceButton({ label, active, busy, onClick, large = false, disabled = false }: {
  label: string; active: boolean; busy: boolean; onClick: () => void; large?: boolean; disabled?: boolean
}) {
  return <button type="button" className={large ? 'mic-hero' : 'mic-small'} aria-label={label} onClick={onClick} disabled={disabled}>
    {busy ? <LoaderCircle aria-hidden="true" className="work-spinner" size={large ? 36 : 21} />
      : active ? <Square size={large ? 32 : 19} /> : <Mic size={large ? 37 : 21} strokeWidth={1.9} />}
  </button>
}

export function App() {
  const [language, setLanguage] = useState(initialLanguage)
  const [darkMode, setDarkMode] = useState(initialDarkMode)
  const [view, setView] = useState<View>('home')
  const [activeId, setActiveId] = useState<string>()
  const [temporary, setTemporary] = useState<Case>()
  const [answers, setAnswers] = useState<Partial<Answers>>({})
  const [proposed, setProposed] = useState<string>()
  const [bankPhase, setBankPhase] = useState<BankPhase>('sample')
  const [review, setReview] = useState<Step>()
  const [done, setDone] = useState<DoneConfirmation>()
  const [missing, setMissing] = useState(false)
  const [notice, setNotice] = useState('')
  const [typing, setTyping] = useState(false)
  const [text, setText] = useState('')
  const [deleting, setDeleting] = useState<string>()
  const [choosingLanguage, setChoosingLanguage] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const store = useCases()
  const [features, setFeatures] = useState(localCapabilities)
  const [transcript, setTranscript] = useState<{ text: string; detected?: string | null }>()
  const speech = useSpeech(features)
  const assistant = useAssistant()
  const textInput = useRef<HTMLInputElement>(null)
  const transcriptRegion = useRef<HTMLDivElement>(null)
  const languageInput = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const previousView = useRef<View>('home')
  const voiceHandler = useRef<(text: string) => void>(() => {})
  const t = (key: CopyKey) => local(language, copy[key])
  const field = fields.find(key => answers[key] === undefined)
  const record = activeId ? store.cases.find(item => item.id === activeId) : temporary
  const crop = record?.kind === 'crop' ? record : undefined

  useEffect(() => { voiceHandler.current = handle })

  useEffect(() => {
    if (transcript) transcriptRegion.current?.scrollIntoView({ block: 'nearest' })
  }, [transcript])

  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    void capabilities(AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])).then(setFeatures).catch(() => {})
    return () => controller.abort()
  }, [online])

  useEffect(() => {
    document.documentElement.lang = language
    try { localStorage.setItem(languageKey, language) } catch { /* The language still applies to this page. */ }
  }, [language])

  useEffect(() => {
    const theme = darkMode ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem(themeKey, theme) } catch { /* The theme still applies to this page. */ }
  }, [darkMode])

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    if (previousView.current !== view) {
      title.current?.focus()
      window.scrollTo(0, 0)
    }
    previousView.current = view
  }, [view])

  function speak(text: string, lang = language) {
    speech.speak(text, lang)
  }

  function message(key: CopyKey) {
    const message = t(key)
    setNotice(message)
    speak(message)
  }

  function navigate(next: View) {
    speech.stop()
    speech.clearNotice()
    setNotice('')
    setText('')
    setTyping(false)
    setDone(undefined)
    setMissing(false)
    setReview(undefined)
    setDeleting(undefined)
    setChoosingLanguage(false)
    setTranscript(undefined)
    assistant.reset()
    setView(next)
  }

  function home() {
    setActiveId(undefined)
    setTemporary(undefined)
    navigate('home')
  }

  function openCases() {
    setActiveId(undefined)
    setTemporary(undefined)
    navigate('cases')
    if (online) void sync()
  }

  function startCrop() {
    setActiveId(undefined)
    setTemporary(undefined)
    setAnswers({})
    setProposed(undefined)
    navigate('intake')
    speak(`${local(language, early)} ${local(language, questions.state)}`)
  }

  function openBank(explainImmediately = false) {
    setActiveId(undefined)
    setTemporary(undefined)
    setBankPhase('sample')
    navigate('bank')
    if (explainImmediately) explainBank()
    else speak(t(features.documents ? 'bankIntro' : 'sampleOnly'))
  }

  function explainBank() {
    setBankPhase('check')
    setNotice('')
    readBankCheck()
  }

  function readBankCheck(lang = language) {
    speak(`${bankExplanation(lang)} ${local(lang, copy.check)}`, lang)
  }

  function checkBank(correct: boolean) {
    if (correct) {
      setNotice('')
      setBankPhase(activeId ? 'finished' : 'consent')
      speak(t(activeId ? 'bankFinished' : 'bankConsent'))
    } else {
      message('wrong')
    }
  }

  function ask(field: Field) {
    setProposed(undefined)
    setNotice('')
    speak(local(language, questions[field]))
  }

  function propose(value: string) {
    if (!field) return
    const validated = intake.shape[field].safeParse(value)
    if (!validated.success) {
      message('invalid')
      return
    }
    setProposed(validated.data)
    setNotice('')
    speak(`${answerLabel(field, validated.data, language, t)}. ${t('confirmAnswer')}`)
  }

  function confirm() {
    if (!field || proposed === undefined) return
    const next = { ...answers, [field]: proposed }
    if (next.damage && (next.insurance !== 'yes' || next.damage !== 'local')) next.notified = 'unknown'
    setAnswers(next)
    setProposed(undefined)
    setNotice('')
    const following = fields.find(key => next[key] === undefined)
    if (following) ask(following)
    else {
      const parsed = intake.safeParse(next)
      if (parsed.success) speak(`${advice(parsed.data, language)} ${t('disclaimer')} ${t('cropConsent')}`)
    }
  }

  function consent(allowed: boolean, kind: 'crop' | 'bank') {
    const parsed = createCase.safeParse(kind === 'crop'
      ? { kind, language, intake: answers, consent: true }
      : { kind, language, understood: true, consent: true })
    if (!parsed.success) { message('invalid'); return }
    const input: CreateCase = parsed.data
    try {
      if (allowed) setActiveId(create(input).id)
      else if (kind === 'crop') setTemporary(newCase(crypto.randomUUID(), { ...input, consent: false }, new Date().toISOString()))
      if (kind === 'bank') {
        setBankPhase('finished')
        setNotice('')
        speak(t('bankFinished'))
      } else {
        navigate('guide')
        const step = input.kind === 'crop' && route(input.intake) === 'insured' ? 'prepare' : 'referral'
        speak(local(language, stepDetail[step]))
      }
    } catch {
      message('syncError')
    }
  }

  function resume(item: Case) {
    setActiveId(item.id)
    setTemporary(undefined)
    setLanguage(item.language)
    navigate(item.kind === 'crop' ? 'guide' : 'bank')
    setBankPhase('finished')
    const step = currentStep(item)
    speak(step ? local(item.language, stepDetail[step]) : local(item.language, copy[item.kind === 'bank' ? 'bankFinished' : 'finished']), item.language)
  }

  function apply(action: CaseAction, item = record) {
    if (!item) return
    try {
      if (activeId) return change(item.id, action)
      const next = transition(item, { id: crypto.randomUUID(), version: item.version, action }, new Date().toISOString())
      setTemporary(next)
      return next
    } catch {
      message(action.type === 'complete' && action.step === 'prepare' ? 'missingRequired' : 'syncError')
    }
  }

  function complete(step: Step) {
    if (!crop || currentStep(crop) !== step) return
    setNotice('')
    const next = apply({ type: 'complete', step })
    setDone(undefined)
    setReview(undefined)
    setMissing(false)
    if (!next) return
    const following = currentStep(next)
    speak(following ? local(language, stepDetail[following]) : t('finished'))
  }

  function back() {
    if (view === 'intake') {
      if (proposed !== undefined && field) { ask(field); return }
      const previous = field ? fields.indexOf(field) - 1 : answers.notified === 'unknown' && (answers.insurance !== 'yes' || answers.damage !== 'local') ? 4 : 5
      if (previous < 0) { home(); return }
      setAnswers(Object.fromEntries(Object.entries(answers).filter(([key]) => fields.indexOf(key as Field) < previous)))
      ask(fields[previous])
      return
    }
    if (view === 'guide' && crop) {
      const last = crop.completed.at(-1)
      if (!review && last) {
        setReview(last)
        speak(local(language, stepDetail[last]))
        return
      }
    }
    if (view === 'document') openBank()
    else if (activeId) openCases()
    else home()
  }

  function setLang(next: Language) {
    speech.stop()
    speech.clearNotice()
    if (next !== language) speech.clearReplay()
    setNotice('')
    setChoosingLanguage(false)
    setLanguage(next)
    setTranscript(undefined)
    assistant.reset()
    if (record && (view === 'bank' || view === 'guide') && record.language !== next) apply({ type: 'language', language: next })
    if (view === 'intake' && field) speak(local(next, proposed === undefined ? questions[field] : copy.confirmAnswer), next)
    if (view === 'bank' && next !== language) {
      if (bankPhase === 'check') readBankCheck(next)
      else if (bankPhase === 'sample') speak(local(next, copy[features.documents ? 'bankIntro' : 'sampleOnly']), next)
      else speak(local(next, copy[bankPhase === 'consent' ? 'bankConsent' : 'bankFinished']), next)
    }
  }

  function print() {
    if (!crop || view !== 'guide') { message('printUnavailable'); return }
    speech.stop()
    window.print()
  }

  function requestDone() {
    if (!crop || view !== 'guide' || review) return
    const step = currentStep(crop)
    if (!step) return
    if (step === 'prepare' && requiredDocuments.some(document => crop.documents[document] !== 'ready')) {
      message('missingRequired')
      return
    }
    setDone({ id: crop.id, version: crop.version, step })
    message('voiceDone')
  }

  function handle(raw: string) {
    if (!raw.trim()) return
    setText('')
    const command = intent(raw)
    if (command === 'repeat') { speech.repeat(); return }
    if (command === 'slow') { speech.repeat(true); return }
    if (command === 'stop') { speech.stop(); return }
    if (command === 'back') { back(); return }
    if (command === 'cases') {
      if (store.cases.length === 1) resume(store.cases[0])
      else { openCases(); speak(store.cases.length ? t('casesDetail') : t('empty')) }
      return
    }
    if (command === 'print') { print(); return }
    if (command === 'language' || choosingLanguage) {
      if (/ગુજરાતી|gujarati|गुजराती/iu.test(raw)) setLang('gu')
      else if (/હિન્દી|હિંદી|hindi|हिंदी|हिन्दी/iu.test(raw)) setLang('hi')
      else {
        setChoosingLanguage(true)
        languageInput.current?.focus()
        message('switchLanguage')
      }
      return
    }
    if (command === 'help' && view !== 'home') { message('commands'); return }
    const affirmative = yesNo(raw)
    if (view === 'intake') {
      if (field && proposed !== undefined) {
        if (affirmative === 'yes') confirm()
        else if (affirmative === 'no') ask(field)
        else message('confirmAnswer')
        return
      }
      if (field) {
        const parsed = parseAnswer(field, raw)
        if (parsed.success) propose(parsed.data)
        else message('invalid')
        return
      }
      if (affirmative === 'yes' || affirmative === 'no') consent(affirmative === 'yes', 'crop')
      else message('cropConsent')
      return
    }
    if (view === 'guide' && crop) {
      if (command === 'bank') {
        const step = review ?? currentStep(crop)
        if (step) speak(local(language, stepDetail[step]))
        else speak(t('finished'))
        return
      }
      if (command === 'done') { requestDone(); return }
      if (command === 'missing') {
        if (currentStep(crop) === 'prepare') {
          const document = mentionedDocument(raw)
          if (document) apply({ type: 'document', document, status: 'missing' })
          setDone(undefined)
          setMissing(true)
          message('missingHelp')
        } else message('help')
        return
      }
      if (done && done.id === crop.id && done.version === crop.version) {
        if (affirmative === 'yes') { complete(done.step); return }
        if (affirmative === 'no') { setDone(undefined); setNotice(''); return }
      }
    }
    if (view === 'bank') {
      if (command === 'bank' || (bankPhase === 'sample' && affirmative === 'yes')) { explainBank(); return }
      if (bankPhase === 'check') {
        const reply = understanding(raw)
        if (reply) checkBank(reply === 'correct')
        else message('check')
        return
      }
      if (bankPhase === 'consent') {
        if (affirmative === 'yes' || affirmative === 'no') consent(affirmative === 'yes', 'bank')
        else message('bankConsent')
        return
      }
    }
    if (view === 'home' && command === 'hello') {
      setNotice('')
      assistant.showAnswer(raw.trim(), { kind: 'welcome', text: t('hello'), sources: [] }, language)
      speak(t('hello'))
      return
    }
    if (view === 'home') {
      const guide = reviewedAnswer(raw, language)
      if (guide) {
        setNotice('')
        assistant.showAnswer(raw.trim(), guide, language)
        speak(guide.text)
        return
      }
    }
    if (view === 'home' && features.questions && online && command !== 'help') {
      setNotice('')
      speech.stop()
      void assistant.ask(raw.trim(), language, speak)
      return
    }
    if (command === 'crop') startCrop()
    else if (command === 'help') message('help')
    else if (command === 'bank') openBank(true)
    else message('unsupported')
  }

  function showTyping() {
    setTyping(true)
    setTimeout(() => textInput.current?.focus(), 0)
  }

  function mic(browserOnly = false) {
    if (['listening', 'processing', 'micPreparing'].includes(speech.state)) { speech.interrupt(); return }
    setNotice('')
    setTranscript(undefined)
    speech.listen(language, (heard, source, detected) => {
      if (source === 'sarvam' || (view === 'home' && features.questions)) setTranscript({ text: heard, detected })
      else voiceHandler.current(heard)
    }, showTyping, browserOnly)
  }

  function deleteCase() {
    if (!deleting) return
    try { remove(deleting); setDeleting(undefined) } catch { message('syncError') }
  }

  function discard() {
    if (window.confirm(t('reloadCase'))) void sync(true)
  }

  const listening = ['listening', 'processing', 'micPreparing'].includes(speech.state)
  const recording = speech.state === 'listening'
  const sarvamRecording = recording && speech.source === 'sarvam'
  const playing = speech.state === 'speaking' || speech.state === 'voicePreparing'
  const working = !!assistant.pending || ['micPreparing', 'processing', 'voicePreparing'].includes(speech.state)
  const voiceStatus = assistant.pending ? 'aiThinking' : speech.state === 'ready' ? 'tap'
    : speech.state === 'processing' && speech.source === 'sarvam' ? 'transcribing' : speech.state
  const micLabel = t(assistant.pending ? 'aiThinking' : sarvamRecording ? 'finishRecording' : listening ? 'stop' : 'tap')
  const inlineAnswer = view === 'intake' && (field === 'state' || field === 'district') && proposed === undefined
  const shouldType = typing || inlineAnswer || (view === 'home' && !!assistant.result)
  const hasAnswerCard = !!(assistant.result || assistant.pending || assistant.failure)
  const showStatus = store.status === 'saving' || store.status === 'pending' || store.status === 'conflict' || (store.status === 'syncError' && online)
  const pageTitle = view === 'cases' ? t('cases') : view === 'bank' ? t('bank') : view === 'document' ? t('liveDocument') : t('crop')
  const workflowView = view === 'bank' || view === 'intake' || view === 'guide'
  const bankFeedback = view === 'bank' && bankPhase === 'check' && notice === t('wrong') ? notice : undefined
  const voiceFeedback = (bankFeedback ? '' : notice) || (speech.notice && t(speech.notice))

  const textForm = shouldType && <form className="text-form" onSubmit={event => {
    event.preventDefault()
    if (assistant.pending) return
    handle(text)
  }}>
    <input ref={textInput} aria-label={t('input')} placeholder={t(view === 'home' && assistant.result ? 'followUp' : 'input')} value={text} onChange={event => setText(event.target.value)} maxLength={maxQuestion} required />
    <button type="submit" aria-label={t('send')} className="button primary" disabled={!!assistant.pending}>
      {assistant.pending ? <LoaderCircle className="work-spinner" size={19} /> : <Send size={19} />}
    </button>
  </form>

  const detectedLanguage = transcript?.detected === 'gu-IN' ? 'gu' : transcript?.detected === 'hi-IN' ? 'hi' : undefined
  const transcriptCard = transcript && <div ref={transcriptRegion} className="transcript-card" role="group" aria-label={t('hearing')}>
    <p className="hint">{t('hearing')}{detectedLanguage && ` · ${t(detectedLanguage === 'gu' ? 'detectedGujarati' : 'detectedHindi')}`}</p>
    <p className="confirmed-value" aria-live="polite" lang={detectedLanguage}>{transcript.text}</p>
    <div className="button-row">
      <button className="button primary" onClick={() => {
        setTranscript(undefined)
        voiceHandler.current(transcript.text)
      }}>{t('sendSpeech')}</button>
      <button className="button secondary" onClick={() => {
        setText(transcript.text)
        setTranscript(undefined)
        showTyping()
      }}>{t('editSpeech')}</button>
    </div>
  </div>

  const providerStatus = speech.source ? <span className="hint voice-provider">
    {t(speech.source === 'sarvam' ? 'sarvamProvider' : 'browserProvider')}
  </span> : null
  const browserOption = speech.browserOption && <button className="text-button" onClick={() => mic(true)}>{t('useBrowserSpeech')}</button>
  const privacyCopy = t('aiDisclosure') + (features.playback ? ` ${t('sarvamPlaybackDisclosure')}` : '')

  return <>
    <div className={view === 'home' ? 'app-shell app-shell--home' : 'app-shell'}>
      <header className="site-header">
        <div className="header-inner">
          <button className="brand" onClick={home} aria-label={`Jan Saarthi · ${t('home')}`}>
            <img src="/mark.svg" alt="" width="39" height="39" /><span lang="en">Jan Saarthi</span>
          </button>
          <div className="header-tools">
            {!online && <span className="offline"><WifiOff size={16} />{t('offline')}</span>}
            <button type="button" className="theme-toggle" aria-label={t('darkMode')} aria-pressed={darkMode}
              title={t('darkMode')} onClick={() => setDarkMode(value => !value)}>
              {darkMode ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
            </button>
            <LanguageDropdown language={language} onChange={setLang} triggerRef={languageInput} />
          </div>
        </div>
      </header>

      {view === 'home' ? <div className="home-surface"><main className="home">
        <section className="home-heading" aria-labelledby="home-title">
          <h1 ref={title} tabIndex={-1} id="home-title" lang="en">Your Voice. <span>Your Right.</span></h1>
          <p className="intro">{t('intro')}</p>
        </section>
        <div className={hasAnswerCard ? 'home-conversation home-conversation--answer' : 'home-conversation home-conversation--idle'}>
          <section className="hero" aria-labelledby="home-voice-title">
            <h2 id="home-voice-title">{t('voiceInteraction')}</h2>
            <div className={recording ? 'voice-hero is-recording' : 'voice-hero'}>
              <svg className="soundwave" aria-hidden="true" viewBox="0 0 350 112" fill="none">
                {[...wave, ...wave.slice().reverse()].map((height, index) =>
                  <line key={index} x1={5 + index * 13.6} x2={5 + index * 13.6} y1={(112 - height) / 2} y2={(112 + height) / 2} />)}
              </svg>
              <div className="mic-ring"><VoiceButton label={micLabel} large active={listening} busy={working} onClick={() => mic()} disabled={!!assistant.pending} /></div>
            </div>
            <div className="home-voice-status">
              <p className={recording ? 'voice-prompt recording-status' : 'voice-prompt'} role="status">
                {recording && <span className="recording-dot" aria-hidden="true" />}{t(voiceStatus)}
              </p>
              {providerStatus}
              {playing && <button className="text-button" onClick={speech.stop}>{t('stop')}</button>}
            </div>
            {features.recognition && <p className="hint">{t('sarvamDisclosure')}</p>}
            {sarvamRecording && <p className="hint">{t('tapToTranscribe')}</p>}
            {!shouldType && <button className="text-button type-link" onClick={showTyping}>{t('typing')}</button>}
            {features.questions && (shouldType || transcript) && (assistant.result
              ? <details className="help home-privacy"><summary>{t('questionPrivacy')}</summary><p className="hint">{privacyCopy}</p></details>
              : <p className="hint home-disclosure">{privacyCopy}</p>)}
            {textForm}
            {transcriptCard}
            {browserOption}
            {(notice || speech.notice) && <p className="voice-feedback" role="status">{notice || (speech.notice && t(speech.notice))}</p>}
          </section>

          {hasAnswerCard && <div className="home-answer">
            <AssistantAnswer result={assistant.result} pending={assistant.pending} failure={assistant.failure}
              retryReady={assistant.retryReady} t={t} replay={() => speech.repeat()} slower={() => speech.repeat(true)} startCrop={startCrop}
              retry={question => void assistant.ask(question, language, speak)} />
          </div>}
          <section className="panel demo-panel" aria-labelledby="demo-title">
            <div className="demo-heading"><h2 id="demo-title">{t('demoQuestions')}</h2><p className="hint">{t('demoHint')}</p></div>
            <ul>{demoQuestions.map(({ topic, question }) => <li key={question.gu}>
              <button type="button" disabled={!!assistant.pending} onClick={() => handle(question[language])}>
                <span><small>{topic[language]}</small><strong>{question[language]}</strong></span>
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </li>)}</ul>
          </section>
        </div>
        <nav className="home-actions" aria-label={t('homeActions')}>
          <button className="home-tile" onClick={openCases}>
            <span className="tile-icon"><FolderOpen size={23} /></span><span><strong>{t('cases')}</strong><small>{t('casesDetail')}</small></span><ChevronRight className="tile-arrow" size={19} />
          </button>
          <button className="home-tile" onClick={() => openBank()}>
            <span className="tile-icon"><ClipboardList size={23} /></span><span><strong>{t('showDocument')}</strong><small>{t('documentDetail')}</small></span><ChevronRight className="tile-arrow" size={19} />
          </button>
          <button className="example" onClick={startCrop}>
            <span className="tile-icon"><Sprout size={22} /></span><span><strong>{t('crop')}</strong><small>{t('example')}</small></span><ChevronRight className="tile-arrow" size={19} />
          </button>
        </nav>
      </main></div> : <main className={workflowView ? 'workspace workflow-workspace' : 'workspace'}>
        <button className="text-button back" onClick={back}><ArrowLeft size={18} />{t('back')}</button>
        <div className="page-heading">
          <h1 tabIndex={-1} ref={title}>{pageTitle}</h1>
          {activeId && !showStatus && store.status === 'synced' && <span className="saved"><ShieldCheck size={16} />{t('synced')}</span>}
          {workflowView && <p className="workflow-intro">{t(view === 'bank' ? 'bankIntro' : 'cropIntro')}</p>}
        </div>

        {view !== 'cases' && <div className="voice-panel" data-voice-state={speech.state}>
          <div className={recording ? 'voice-controls is-recording' : 'voice-controls'}>
            <VoiceButton label={micLabel} active={listening} busy={working} onClick={() => mic()} />
            <div className="voice-state">
              <strong className={recording ? 'recording-status' : undefined} role="status">
                {recording && <span className="recording-dot" aria-hidden="true" />}{t(voiceStatus)}
              </strong>
              {providerStatus}
              {workflowView && features.recognition && <p className="hint">{t('sarvamDisclosure')}</p>}
            </div>
            <div className="voice-tools">
              {playing && <button className="text-button" onClick={speech.stop}><Square size={15} />{t('stop')}</button>}
              <button className="text-button" onClick={() => speech.repeat()}><Volume2 size={17} />{t('repeat')}</button>
              <button className="text-button" onClick={showTyping}>{workflowView && <Keyboard size={17} />}{t('typing')}</button>
            </div>
          </div>
          {!workflowView && features.recognition && <p className="hint">{t('sarvamDisclosure')}</p>}
          {sarvamRecording && <p className="hint">{t('tapToTranscribe')}</p>}
          {!inlineAnswer && textForm}
          {transcriptCard}
          {browserOption}
          {voiceFeedback && <p className={workflowView ? 'inline-notice voice-feedback-message' : 'hint inline-notice'} role="status">{voiceFeedback}</p>}
        </div>}

        {showStatus && (activeId || view === 'cases') && <div className="sync-panel" role="status">
          <span>{t(store.status as 'saving' | 'pending' | 'conflict' | 'syncError')}</span>
          {(store.status === 'syncError' || (store.status === 'pending' && online)) &&
            <button className="text-button" onClick={() => void sync()}>{t('retry')}</button>}
          {store.status === 'conflict' && <button className="text-button" onClick={discard}>{t('reloadCase')}</button>}
        </div>}

        {view === 'cases' && <>
          <p className="hint">{t('localOnly')}</p>
          {!store.cases.length ? <div className="panel case-empty"><FolderOpen size={26} /><p>{t(store.status === 'loading' ? 'loading' : 'empty')}</p></div> :
            <ul className="case-list">{store.cases.map(item => <li className="panel" key={item.id}>
              <div><h2>{caseTitle(item, language)}</h2>
                <p>{currentStep(item) ? local(language, stepTitle[currentStep(item)!]) : t(item.kind === 'bank' ? 'bankFinished' : 'finished')}</p>
                <time dateTime={item.updatedAt}>{new Intl.DateTimeFormat(language === 'gu' ? 'gu-IN' : 'hi-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(new Date(item.updatedAt))}</time>
              </div>
              {deleting === item.id ? <div className="delete-confirm"><p>{t('deleteConfirm')}</p><div className="button-row">
                <button className="button danger" onClick={deleteCase}>{t('remove')}</button>
                <button className="text-button" onClick={() => setDeleting(undefined)}>{t('cancel')}</button>
              </div></div> : <div className="button-row">
                <button className="button secondary" onClick={() => resume(item)}>{t('resume')}<ChevronRight size={16} /></button>
                <button className="icon-button" aria-label={t('remove')} onClick={() => setDeleting(item.id)}><Trash2 size={18} /></button>
              </div>}
            </li>)}</ul>}
          {notice && <p className="error-text" role="alert">{notice}</p>}
        </>}

        {view === 'intake' && <Intake field={field} answers={answers} proposed={proposed} language={language} t={t} propose={propose}
          confirm={confirm} correct={() => { if (field) ask(field) }} consent={allowed => consent(allowed, 'crop')}
          answerInput={inlineAnswer ? textForm : undefined} />}
        {view === 'guide' && (crop
          ? <Guide record={crop} language={language} t={t} complete={complete} update={action => { apply(action); setDone(undefined) }}
            pause={openCases} review={review} setReview={step => { setReview(step); setDone(undefined) }} missing={missing}
            speak={speak} saved={!!activeId} confirmation={done?.version === crop.version} requestPrint={print} />
          : <div className="panel section-panel"><p>{t('syncError')}</p><button className="button secondary" onClick={openCases}>{t('cases')}</button></div>)}
        {view === 'document' && <LiveDocument key={language} language={language} online={online} cloudPlayback={features.playback} t={t} speak={speak} />}
        {view === 'bank' && <Bank phase={bankPhase} language={language} t={t} explain={explainBank} answer={checkBank}
          consent={allowed => consent(allowed, 'bank')} repeat={() => speak(bankExplanation(language))}
          type={showTyping} liveAvailable={features.documents} feedback={bankFeedback}
          upload={features.documents && !activeId ? () => navigate('document') : undefined} />}
      </main>}

      <footer className="footer">
        <div className="footer-inner"><span className="footer-caption"><ShieldCheck size={16} />{t('disclaimer')}</span>
          <details className="help footer-help"><summary><CircleHelp size={16} />{t('helpCommands')}</summary><p>{t('commands')}</p></details>
        </div>
      </footer>
    </div>
    {view === 'guide' && crop && <PrintGuide record={crop} />}
  </>
}
