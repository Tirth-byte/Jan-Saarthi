import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { fields, today } from '../shared/workflow'
import type { Field, Intake as Answers, Language } from '../shared/workflow'
import { advice, damageOptions, early, local, questions } from './copy'
import { CropAdvisory, StepCount } from './Guide'
import type { Translate } from './Guide'

export function answerLabel(field: Field, value: string, language: Language, t: Translate) {
  if (field === 'damage') return local(language, damageOptions[value as Answers['damage']])
  if (field === 'insurance' || field === 'notified') return t(value as Answers['insurance'])
  return value
}

export function Intake({ field, answers, proposed, language, t, propose, confirm, correct, consent, answerInput }: {
  field?: Field; answers: Partial<Answers>; proposed?: string; language: Language; t: Translate
  propose: (value: string) => void; confirm: () => void; correct: () => void; consent: (allowed: boolean) => void
  answerInput?: ReactNode
}) {
  const visibleFields = fields.filter(key => key !== 'notified' || (answers.insurance === 'yes' && answers.damage === 'local'))
  const position = field ? visibleFields.indexOf(field) + 1 : 0
  return <>
    <CropAdvisory t={t} message={field ? local(language, early) : advice(answers as Answers, language)} />
    <section className="panel section-panel workflow-card intake-card">
      {field ? <>
        <div className="intake-progress">
          <StepCount t={t} current={position} total={visibleFields.length} />
          <div className="question-progress" aria-hidden="true">
            {visibleFields.map((key, index) => <span key={key} className={index < position ? 'filled' : ''} />)}
          </div>
        </div>
        <h2>{proposed === undefined ? local(language, questions[field]) : t('confirmAnswer')}</h2>
        {answerInput}
        {proposed !== undefined ? <>
          <div className="workflow-confirmation"><p className="confirmed-value">{answerLabel(field, proposed, language, t)}</p>
            <p className="hint">{t('answerCheck')}</p></div>
          <div className="button-row">
            <button className="button primary" onClick={confirm}>{t('confirm')}<ChevronRight size={18} /></button>
            <button className="button secondary" onClick={correct}>{t('correct')}</button>
          </div>
        </> : field === 'date' ? <form className="button-row" onSubmit={event => {
          event.preventDefault()
          propose(String(new FormData(event.currentTarget).get('date')))
        }}>
          <input type="date" name="date" lang={language} max={today()} required aria-label={local(language, questions.date)} />
          <button className="button primary" type="submit">{t('send')}</button>
        </form> : field === 'damage' || field === 'insurance' || field === 'notified' ?
          <div className="button-row">{(field === 'damage' ? Object.keys(damageOptions) : ['yes', 'no', 'unknown']).map(value =>
            <button className="button secondary" key={value} onClick={() => propose(value)}>{answerLabel(field, value, language, t)}</button>
          )}</div> : null}
      </> : <>
        <h2>{t('cropConsent')}</h2><p>{t('disclaimer')}</p>
        <div className="button-row">
          <button className="button primary" onClick={() => consent(true)}>{t('save')}</button>
          <button className="button secondary" onClick={() => consent(false)}>{t('continueNoSave')}</button>
        </div>
      </>}
    </section>
  </>
}
