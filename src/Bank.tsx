import { Building2, ChevronRight, CircleAlert, FileText, Keyboard, Volume2 } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Language } from '../shared/workflow'
import { local, sample } from './copy'
import type { Translate } from './Guide'

export type BankPhase = 'sample' | 'check' | 'consent' | 'finished'

export function Bank({ phase, language, t, explain, answer, consent, repeat, type, upload, liveAvailable, feedback }: {
  phase: BankPhase; language: Language; t: Translate; explain: () => void; answer: (correct: boolean) => void
  consent: (allowed: boolean) => void; repeat: () => void; type: () => void
  upload?: () => void; liveAvailable: boolean; feedback?: string
}) {
  const explanationHeading = useRef<HTMLHeadingElement>(null)
  const focusExplanation = useRef(false)
  useEffect(() => {
    if (!focusExplanation.current || phase !== 'check') return
    focusExplanation.current = false
    explanationHeading.current?.focus()
  }, [phase])

  return <div className={phase === 'sample' ? 'bank-layout' : 'bank-layout bank-layout--explained'}>
    <article className="panel bank-paper workflow-card">
      <div className="paper-head"><div className="tile-icon"><Building2 size={22} /></div><div>
        <span className="sample-label">{t('sample')}</span><h2>{local(language, sample.name)}</h2>
      </div></div>
      <dl>
        <dt>{t('purpose')}</dt><dd>{local(language, sample.subject)}</dd>
        <dt>{t('amount')}</dt><dd><strong>{sample.amount}</strong></dd>
        <dt>{t('deadline')}</dt><dd><strong>{local(language, sample.deadline)}</strong></dd>
        <dt>{t('action')}</dt><dd>{local(language, sample.request)}</dd>
      </dl>
      {phase === 'sample' && <div className="bank-paper-action">
        <button className="button primary" onClick={() => { focusExplanation.current = true; explain() }}>
          <Volume2 size={18} />{t('explain')}
        </button>
      </div>}
    </article>
    {phase !== 'sample' && <div className="bank-outcome">
      <section className="panel section-panel workflow-card bank-explanation">
        <h2 ref={explanationHeading} tabIndex={-1}>{t('bankSays')}</h2><p>{local(language, sample.summary)}</p>
        <h3>{t('bankNext')}</h3><p>{local(language, sample.request)}</p>
        <div className="callout caution"><CircleAlert size={18} /><p>{t('warning')}</p></div>
        <div className="button-row">
          <button className="text-button" onClick={repeat}><Volume2 size={16} />{t('repeat')}</button>
          <button className="text-button" onClick={type}><Keyboard size={16} />{t('typing')}</button>
        </div>
      </section>
      {phase === 'check' && <section className="panel section-panel workflow-card">
        <h2>{t('check')}</h2>
        {feedback && <p className="error-text" role="alert">{feedback}</p>}
        <div className="button-row">
          <button className="button secondary" onClick={() => answer(true)}>{t('branch')}</button>
          <button className="button secondary" onClick={() => answer(false)}>{t('printedLink')}</button>
        </div>
      </section>}
      {phase === 'consent' && <section className="panel section-panel workflow-card">
        <h2>{t('bankConsent')}</h2>
        <div className="button-row"><button className="button primary" onClick={() => consent(true)}>{t('save')}</button>
          <button className="button secondary" onClick={() => consent(false)}>{t('continueNoSave')}</button></div>
      </section>}
      {phase === 'finished' && <p className="hint">{t('bankFinished')}</p>}
    </div>}
    {upload ? <button type="button" className="button secondary bank-supplement" onClick={upload}>
      <FileText size={18} />{t('liveDocument')}<ChevronRight size={16} />
    </button> : !liveAvailable && <p className="hint bank-supplement bank-availability">{t('sampleOnly')}</p>}
  </div>
}
