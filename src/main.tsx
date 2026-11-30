import { Component, StrictMode } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-gujarati'
import '@fontsource-variable/noto-sans-devanagari'
import { App } from './App'
import { copy, local } from './copy'
import './styles.css'

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() { return { failed: true } }

  render() {
    if (!this.state.failed) return this.props.children
    const language = document.documentElement.lang === 'hi' ? 'hi' : 'gu'
    return <main className="workspace"><div className="panel section-panel" role="alert">
      <h1>Jan Saarthi</h1><p>{local(language, copy.fatal)}</p>
      <button className="button primary" onClick={() => location.reload()}>{local(language, copy.retry)}</button>
    </div></main>
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // Live guidance remains available if the browser disables offline caching.
    })
  })
}
