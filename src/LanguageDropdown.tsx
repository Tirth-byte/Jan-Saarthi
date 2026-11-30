import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, RefObject } from 'react'
import { Check, ChevronDown, Globe, Sparkles } from 'lucide-react'
import type { Language } from '../shared/workflow'
import { copy, local } from './copy'

const languages = [
  { id: 'gu', name: 'ગુજરાતી', english: 'Gujarati' },
  { id: 'hi', name: 'हिन्दी', english: 'Hindi' },
] as const

const planned = [
  { id: 'mr', name: 'मराठी', english: 'Marathi' },
  { id: 'ta', name: 'தமிழ்', english: 'Tamil' },
  { id: 'te', name: 'తెలుగు', english: 'Telugu' },
  { id: 'bn', name: 'বাংলা', english: 'Bengali' },
] as const

export function LanguageDropdown({ language, onChange, triggerRef }: {
  language: Language
  onChange: (value: Language) => void
  triggerRef: RefObject<HTMLButtonElement | null>
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const options = useRef<Record<Language, HTMLButtonElement | null>>({ gu: null, hi: null })
  const headingId = useId()
  const listId = useId()
  const selected = language === 'gu' ? languages[0] : languages[1]

  useEffect(() => {
    if (!open) return
    options.current[language]?.focus()
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open, language])

  function close() {
    setOpen(false)
    triggerRef.current?.focus()
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (open && (event.key === 'Escape' || (event.key === 'Tab' && event.shiftKey))) {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }

    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    if (!open && (event.key === 'Home' || event.key === 'End')) return
    event.preventDefault()
    if (!open) {
      setOpen(true)
      return
    }
    if (event.key === 'Home') options.current.gu?.focus()
    else if (event.key === 'End') options.current.hi?.focus()
    else {
      const current = document.activeElement
      options.current[current === options.current.gu ? 'hi' : current === options.current.hi ? 'gu' : language]?.focus()
    }
  }

  return <div className="language-picker" ref={root} onKeyDown={handleKey} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <button type="button" className="language-trigger" ref={triggerRef}
      aria-label={`${local(language, copy.language)}: ${selected.name}`}
      aria-expanded={open} aria-haspopup="listbox" aria-controls={open ? listId : undefined}
      onClick={() => setOpen(value => !value)}>
      <Globe className="language-icon" size={18} aria-hidden="true" />
      <span lang={language}>{selected.name}</span>
      <ChevronDown className="language-chevron" size={15} aria-hidden="true" />
    </button>

    {open && <div className="language-dropdown">
      <div className="language-dropdown-heading">
        <h2 id={headingId} lang="en">Choose your language</h2>
        <p lang={language}>{language === 'gu' ? 'જે ભાષામાં વાત કરવી છે તે પસંદ કરો.' : 'जिस भाषा में बात करनी है, उसे चुनें।'}</p>
      </div>
      <div id={listId} role="listbox" aria-labelledby={headingId} className="language-options">
        {languages.map(({ id, name, english }) => <button key={id} type="button" role="option" aria-selected={id === language}
          aria-labelledby={`${listId}-${id}-name ${listId}-${id}-english`}
          tabIndex={-1} ref={node => { options.current[id] = node }} onClick={() => {
            close()
            if (id !== language) onChange(id)
          }}>
          <span>
            <strong id={`${listId}-${id}-name`} lang={id}>{name}</strong>
            <span className="language-english" id={`${listId}-${id}-english`} lang="en">{english}</span>
          </span>
          {id === language && <Check className="language-icon" size={17} aria-hidden="true" />}
        </button>)}
      </div>
      <div className="language-upcoming">
        <h3 lang="en"><Sparkles size={14} aria-hidden="true" />Coming soon</h3>
        <ul>
          {planned.map(({ id, name, english }) => <li key={id} aria-disabled="true">
            <strong lang={id}>{name}</strong><span className="language-english" lang="en">{english}</span>
          </li>)}
        </ul>
        <p lang="en">More Indian languages are planned.</p>
      </div>
    </div>}
  </div>
}
