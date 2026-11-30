import { useEffect, useRef, useState } from 'react'
import { Camera, Check, ChevronRight, CircleHelp, ExternalLink, FileCheck2, Phone, Printer, Volume2 } from 'lucide-react'
import { currentStep, requiredDocuments, sources, steps } from '../shared/workflow'
import type { Case, CaseAction, Document, Language, Step } from '../shared/workflow'
import { advice, copy, damageOptions, documentLabels, local, stepDetail, stepTitle } from './copy'
import type { CopyKey } from './copy'

export type Translate = (key: CopyKey) => string
export type CropCase = Extract<Case, { kind: 'crop' }>

export function CropAdvisory({ t, message }: { t: Translate; message: string }) {
  return <aside className="workflow-advisory" aria-label={t('cropReporting')}>
    <CircleHelp size={19} aria-hidden="true" />
    <div><strong>{t('cropReporting')}</strong><p>{message}</p></div>
    <a href="tel:14447"><Phone size={15} aria-hidden="true" />{t('report')}</a>
  </aside>
}

export function StepCount({ t, current, total }: { t: Translate; current: number; total: number }) {
  return <p className="workflow-step-count">{t('stepCount').replace('{current}', String(current)).replace('{total}', String(total))}</p>
}

function Photo({ t, onClear, onGuide }: { t: Translate; onClear: () => void; onGuide: () => void }) {
  const [preview, setPreview] = useState('')
  const [invalid, setInvalid] = useState(false)
  const revision = useRef(0)
  const url = useRef('')
  useEffect(() => () => {
    revision.current += 1
    URL.revokeObjectURL(url.current)
  }, [])

  async function choose(file?: File) {
    const attempt = ++revision.current
    URL.revokeObjectURL(url.current)
    url.current = ''
    setPreview('')
    setInvalid(false)
    if (!file) return
    const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer().catch(() => new ArrayBuffer(0)))
    if (attempt !== revision.current) return
    const jpeg = file.type === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    const png = file.type === 'image/png' && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)
    const webp = file.type === 'image/webp' && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8)) === 'WEBP'
    if (file.size > 10 * 1024 * 1024 || !(jpeg || png || webp)) {
      setInvalid(true)
      return
    }
    const candidate = URL.createObjectURL(file)
    const image = new Image()
    image.src = candidate
    try {
      await image.decode()
      if (attempt !== revision.current) {
        URL.revokeObjectURL(candidate)
        return
      }
      url.current = candidate
      setPreview(candidate)
    } catch {
      URL.revokeObjectURL(candidate)
      if (attempt === revision.current) setInvalid(true)
    }
  }

  return <details className="photo">
    <summary><Camera size={18} />{t('photo')} <span>{t('optional')}</span></summary>
    <p>{t('photoGuide')}</p>
    <button className="text-button" onClick={onGuide}><Volume2 size={17} />{t('repeat')}</button>
    <input aria-label={t('photo')} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      void choose(file)
    }} />
    {invalid && <p role="alert" className="error-text">{t('photoError')}</p>}
    {preview && <div className="photo-preview">
      <img src={preview} alt={t('photoAlt')} />
      <div className="button-row">
        <button className="button secondary" onClick={onClear}>{t('photoClear')}</button>
        <button className="text-button" onClick={() => void choose()}>{t('removePhoto')}</button>
      </div>
    </div>}
  </details>
}

export function Guide({ record, language, t, complete, update, pause, review, setReview, missing, speak, saved, confirmation, requestPrint }: {
  record: CropCase; language: Language; t: Translate; complete: (step: Step) => void
  update: (action: CaseAction) => void; pause: () => void; review?: Step; setReview: (step?: Step) => void
  missing: boolean; speak: (text: string) => void; saved: boolean; confirmation: boolean
  requestPrint: () => void
}) {
  const active = currentStep(record)
  const shown = review ?? active
  const isActive = !!active && active === shown
  const stepsList = steps(record)
  const checklistReady = requiredDocuments.every(document => record.documents[document] === 'ready')
  const setDocument = (document: Document, status: 'ready' | 'missing') => update({ type: 'document', document, status })
  return <>
    <CropAdvisory t={t} message={advice(record.intake, language)} />
    <section className="panel section-panel workflow-card">
      {shown && <StepCount t={t} current={stepsList.indexOf(shown) + 1} total={stepsList.length} />}
      <nav className="progress-strip" aria-label={t('step')}>
        {stepsList.map((item, index) => <button key={item} type="button" aria-current={item === active ? 'step' : undefined}
          className={record.completed.includes(item) ? 'complete' : item === active ? 'current' : ''}
          disabled={item !== active && !record.completed.includes(item)} onClick={() => setReview(item === active ? undefined : item)}>
          <span>{record.completed.includes(item) ? <Check size={15} /> : index + 1}</span>
          <span>{local(language, stepTitle[item])}</span>
        </button>)}
      </nav>
      {shown ? <>
        <h2>{local(language, stepTitle[shown])}</h2>
        <p>{local(language, stepDetail[shown])}</p>
        {shown === 'prepare' && isActive && <>
          <ul className="checklist">{requiredDocuments.map(document => <li key={document}>
            <div>
              {local(language, documentLabels[document])}
              {record.documents[document] === 'missing' && <small>{t('missing')}</small>}
            </div>
            <button type="button" className="choice" aria-pressed={record.documents[document] === 'ready'} onClick={() => setDocument(document, 'ready')}>{t('ready')}</button>
            <button type="button" className="choice" aria-pressed={record.documents[document] === 'missing'} onClick={() => setDocument(document, 'missing')}>{t('missing')}</button>
          </li>)}</ul>
          {(missing || Object.values(record.documents).includes('missing')) && <div className="callout muted"><CircleHelp size={18} /><p>{t('missingHelp')}</p></div>}
          <Photo t={t} onClear={() => setDocument('photo', 'ready')} onGuide={() => speak(t('photoGuide'))} />
          {record.documents.photo === 'ready' && <p className="photo-status"><Check size={16} />{local(language, documentLabels.photo)} · {t('ready')}</p>}
          {!checklistReady && <p className="hint">{t('missingRequired')}</p>}
        </>}
        {isActive && <button type="button" className="button primary" disabled={shown === 'prepare' && !checklistReady} onClick={() => complete(shown)}>
          <Check size={18} />{t(confirmation ? 'confirm' : 'done')}</button>}
        {!isActive && <button type="button" className="button secondary" onClick={() => setReview(undefined)}>{t('resume')} <ChevronRight size={17} /></button>}
      </> : <div className="finished"><FileCheck2 size={28} /><h2>{t('finished')}</h2></div>}
    </section>
    <div className="button-row guide-actions">
      <button type="button" className="button secondary" onClick={requestPrint}><Printer size={18} />{t('print')}</button>
      {saved && <button type="button" className="text-button" onClick={pause}>{t('pause')}</button>}
    </div>
    <p className="hint">{t(saved ? 'disclaimer' : 'unsaved')}</p>
    <details className="help">
      <summary>{t('official')}</summary>
      <ul>{sources.map(source => <li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}<ExternalLink size={14} /></a></li>)}</ul>
    </details>
  </>
}

export function PrintGuide({ record }: { record: CropCase }) {
  const active = currentStep(record)
  const answers = record.intake
  return <article className="print-guide" lang="gu">
    <h1>જન સારથી · પાક નુકસાન માર્ગદર્શિકા</h1>
    <p><strong>આ સત્તાવાર અરજી નથી.</strong> {copy.disclaimer[0]}</p>
    <dl>
      <dt>રાજ્ય અને જિલ્લો</dt><dd>{answers.state} · {answers.district}</dd>
      <dt>નુકસાનની તારીખ</dt><dd>{answers.date}</dd>
      <dt>નુકસાનનો પ્રકાર</dt><dd>{damageOptions[answers.damage][0]}</dd>
      <dt>PMFBY વીમો</dt><dd>{copy[answers.insurance][0]}</dd>
    </dl>
    <p>{advice(answers, 'gu')}</p>
    <h2>આગળનું પગલું</h2>
    <p>{active ? stepTitle[active][0] : copy.finished[0]}</p>
    <h2>કાર્ય યાદી</h2>
    <ol>{steps(record).map(item => <li key={item}>
      <strong>{stepTitle[item][0]} · {record.completed.includes(item) ? 'પૂર્ણ' : 'બાકી'}</strong>
      <p>{stepDetail[item][0]}</p>
    </li>)}</ol>
    {steps(record).includes('prepare') && <>
      <h2>જરૂરી માહિતી</h2>
      <ul>{requiredDocuments.map(doc => <li key={doc}>{documentLabels[doc][0]} · {record.documents[doc] === 'ready' ? 'તૈયાર' : 'બાકી'}</li>)}
        <li>{documentLabels.photo[0]} · વૈકલ્પિક{record.documents.photo === 'ready' ? ' · ચકાસ્યો' : ''}</li>
      </ul>
    </>}
    <h2>સત્તાવાર સ્ત્રોત</h2>
    <ul>{sources.map(source => <li key={source.url}>{source.title}<br /><a href={source.url}>{source.url}</a></li>)}</ul>
  </article>
}
