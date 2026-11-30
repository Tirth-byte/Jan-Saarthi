import { resolve } from 'node:path'
import { createServer } from 'vite'
import { makeApp } from '../server/app.js'
import type { Providers } from '../server/assistant.js'
import { openStore } from '../server/store.js'
import { amount, due, guQuestion, wavSample } from './provider-fixtures.js'

const fixture: Providers = {
  gemini: {
    async ask(input) {
      const followUp = input.history.at(-1)?.question === guQuestion
      return { topic: 'general', answer: input.language === 'hi' ? 'जमा और निकासी खाते में आने और जाने वाले पैसे हैं।'
        : followUp ? 'ઉપાડ એટલે ખાતામાંથી પૈસા કાઢવા.' : 'જમા એટલે ખાતામાં પૈસા મૂકવા.' }
    },
    async document() {
      return {
        readability: 'clear', type: 'बैंक नोटिस', purpose: 'किस्त का स्मरण',
        extractedText: `INR ${amount}\nDue date: ${due}\nCheck your loan statement at your branch.`,
        dates: [due], amounts: [amount], actions: ['Check your loan statement at your branch.'],
        explanation: 'इस नोटिस में एक किस्त और उसकी तारीख़ लिखी है।', uncertainty: [],
      }
    },
  },
  sarvam: {
    async transcribe() { return { text: guQuestion, language: 'gu-IN' } },
    async speak() { return wavSample() },
  },
}

for (const [port, providers] of [[3179, {}], [3180, fixture]] as const) {
  const store = openStore(':memory:')
  makeApp(store, resolve('dist/client'), providers).listen(port)
}

const development = await createServer({
  cacheDir: 'node_modules/.vite-assistant-tests',
  server: { port: 3181, proxy: { '/api': { target: 'http://127.0.0.1:3180' } } },
})
await development.listen()
