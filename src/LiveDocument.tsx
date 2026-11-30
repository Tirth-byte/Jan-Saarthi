import { useEffect, useRef, useState } from 'react'
import { Camera, CircleAlert, Volume2 } from 'lucide-react'
import { imageTypes, maxImageBytes } from '../shared/assistant'
import type { DocumentResult } from '../shared/assistant'
import type { Language } from '../shared/workflow'
import { CloudError, readDocument } from './cloud'
import type { Translate } from './Guide'

export function LiveDocument({ language, online, cloudPlayback, t, speak }: {
  language: Language; online: boolean; cloudPlayback: boolean; t: Translate; speak: (text: string) => void
}) {
  const [image, setImage] = useState<{ file: File; url: string }>()
  const [consent, setConsent] = useState(false)
  const [working, setWorking] = useState(false)
  const [result, setResult] = useState<DocumentResult>()
  const [error, setError] = useState<'docInvalid' | 'aiFailed' | 'aiBusy'>()
  const preview = useRef<string | undefined>(undefined)
  const request = useRef<AbortController | undefined>(undefined)

  useEffect(() => () => {
    request.current?.abort()
    if (preview.current) URL.revokeObjectURL(preview.current)
  }, [])

  function choose(file?: File) {
    request.current?.abort()
    request.current = undefined
    if (preview.current) URL.revokeObjectURL(preview.current)
    preview.current = undefined
    setWorking(false)
    setImage(undefined)
    setResult(undefined)
    setConsent(false)
    setError(undefined)
    if (!file) return
    if (!file.size || file.size > maxImageBytes || !imageTypes.some(type => type === file.type)) {
      setError('docInvalid')
      return
    }
    const url = URL.createObjectURL(file)
    preview.current = url
    setImage({ file, url })
  }

  async function analyze() {
    if (!image || !consent || request.current || !online) return
    const controller = new AbortController()
    request.current = controller
    setWorking(true)
    setConsent(false)
    setError(undefined)
    setResult(undefined)
    try {
      const response = await readDocument(image.file, language, AbortSignal.any([controller.signal, AbortSignal.timeout(23000)]))
      if (controller.signal.aborted) return
      setResult(response)
      if (response.readability === 'unreadable') speak(t('docUnreadable'))
      else speak(response.explanation ? `${response.explanation} ${t('warning')}` : t('warning'))
    } catch (failure) {
      if (controller.signal.aborted) return
      const code = failure instanceof CloudError ? failure.code : ''
      setError(code === 'invalid_image' || code === 'request_too_large' ? 'docInvalid'
        : ['rate_limited', 'provider_busy', 'provider_overloaded'].includes(code) ? 'aiBusy' : 'aiFailed')
    } finally {
      if (request.current === controller) {
        request.current = undefined
        setWorking(false)
      }
    }
  }

  return <>
    <section className="panel section-panel" aria-busy={working}>
      <p>{t('liveDocumentDetail')}</p>
      <div className="button-row">
        <label className="button secondary document-select">
          <Camera size={19} /><span>{t('cameraOnly')}</span>
          <input type="file" className="sr-only" accept={imageTypes.join(',')} capture="environment" aria-label={t('cameraOnly')} onChange={event => {
            choose(event.target.files?.[0])
            event.target.value = ''
          }} />
        </label>
        <label className="button secondary document-select">
          <span>{t('fileOnly')}</span>
          <input type="file" className="sr-only" accept={imageTypes.join(',')} aria-label={t('fileOnly')} onChange={event => {
            choose(event.target.files?.[0])
            event.target.value = ''
          }} />
        </label>
      </div>
      {image && <>
        <img className="document-preview" src={image.url} alt={t('docPreview')} onError={() => { choose(); setError('docInvalid') }} />
        {!result && !working && <>
          <label className="document-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
            <span>{t('docConsent')}{cloudPlayback && ` ${t('docVoiceConsent')}`}</span></label>
          <button className="button primary" disabled={!online || !consent} onClick={() => void analyze()}>{t('docSend')}</button>
        </>}
        <button className="text-button" onClick={() => choose()}>{t('removePhoto')}</button>
      </>}
      {!online && <p className="hint">{t('onlineRequired')}</p>}
      {working && <p role="status">{t('docThinking')}</p>}
      {error && <p role="alert" className="error-text">{t(error)}</p>}
    </section>
    {result && (result.readability === 'unreadable' ? <p className="callout" role="status">{t('docUnreadable')}</p> : <>
      <section className="panel section-panel">
        <h2>{t('docExtracted')}</h2>
        {result.readability === 'partial' && <p className="hint">{t('docPartial')}</p>}
        <dl className="document-details">
          {result.type && <><dt>{t('docType')}</dt><dd>{result.type}</dd></>}
          {result.purpose && <><dt>{t('purpose')}</dt><dd>{result.purpose}</dd></>}
          {([['documentDates', result.dates], ['amount', result.amounts], ['documentActions', result.actions], ['uncertain', result.uncertainty]] as const)
            .filter(([, values]) => values.length).map(([key, values]) => <div key={key}>
              <dt>{t(key)}</dt><dd><ul>{values.map((value, index) => <li key={index}>{value}</li>)}</ul></dd>
            </div>)}
        </dl>
        <details className="help"><summary>{t('docExtracted')}</summary><p className="document-extracted">{result.extractedText}</p></details>
      </section>
      <section className="panel section-panel">
        <h2>{t('docExplanation')}</h2><p>{result.explanation}</p>
        <div className="callout caution"><CircleAlert size={21} /><p>{t('warning')}</p></div>
        <button className="text-button" onClick={() => speak(`${result.explanation} ${t('warning')}`)}><Volume2 size={18} />{t('repeat')}</button>
      </section>
    </>)}
  </>
}
