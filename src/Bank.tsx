import { Building2, CircleAlert, FileText, Volume2 } from 'lucide-react'
import { copy, explanation, local, sample } from './copy'
import type { Translate } from './Guide'

export type BankPhase = 'sample' | 'check' | 'consent' | 'finished'

export function Bank({ phase, t, explain, answer, consent, repeat }: {
  phase: BankPhase; t: Translate; explain: () => void; answer: (correct: boolean) => void
  consent: (allowed: boolean) => void; repeat: () => void
}) {
  return <>
    <div className="callout muted"><FileText size={19} /><p>{t('sampleOnly')}</p></div>
    <article className="panel bank-paper" lang="hi">
      <div className="paper-head"><div className="tile-icon"><Building2 size={22} /></div><div>
        <span className="sample-label">{copy.sample[1]}</span><h2>{sample.name}</h2>
      </div></div>
      <dl>
        <dt>{copy.purpose[1]}</dt><dd>{sample.subject}</dd>
        <dt>{copy.amount[1]}</dt><dd>{sample.amount}</dd>
        <dt>{copy.deadline[1]}</dt><dd>{sample.deadline}</dd>
        <dt>{copy.action[1]}</dt><dd>{sample.request}</dd>
      </dl>
    </article>
    {phase === 'sample' ? <button className="button primary" onClick={explain}><Volume2 size={19} />{t('explain')}</button> : <>
      <section className="panel section-panel" lang="hi">
        <h2>{copy.explain[1]}</h2><p>{explanation}</p>
        <div className="callout caution"><CircleAlert size={21} /><p>{local('hi', copy.warning)}</p></div>
        <button className="text-button" onClick={repeat}><Volume2 size={18} />{t('repeat')}</button>
      </section>
      {phase === 'check' && <section className="panel section-panel" lang="hi">
        <h2>{copy.check[1]}</h2>
        <div className="button-row">
          <button className="button secondary" onClick={() => answer(true)}>{copy.branch[1]}</button>
          <button className="button secondary" onClick={() => answer(false)}>{copy.printedLink[1]}</button>
        </div>
      </section>}
      {phase === 'consent' && <section className="panel section-panel">
        <h2>{t('bankConsent')}</h2>
        <div className="button-row"><button className="button primary" onClick={() => consent(true)}>{t('save')}</button>
          <button className="button secondary" onClick={() => consent(false)}>{t('continueNoSave')}</button></div>
      </section>}
      {phase === 'finished' && <p className="hint">{t('bankFinished')}</p>}
    </>}
  </>
}
