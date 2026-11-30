import { expect, test } from '@playwright/test'
import { copy } from '../src/copy'
import { demoQuestions } from '../shared/guidance'
import { amount, due, fictionalNotice, guQuestion } from './provider-fixtures'

const liveFixture = 'http://localhost:3180'
const development = 'http://localhost:3181'

test('microphone encodes a clip, shows the transcript, then asks Gemini and plays Sarvam audio', async ({ page, context }) => {
  await context.grantPermissions(['microphone'], { origin: development })
  await page.goto(development)
  await expect(page.getByText(copy.sarvamDisclosure[0])).toBeVisible()
  await page.getByRole('button', { name: copy.tap[0], exact: true }).click()
  await expect(page.getByText(copy.listening[0], { exact: true })).toBeVisible()
  await expect(page.getByText(copy.tapToTranscribe[0], { exact: true })).toBeVisible()
  await expect(page.locator('.voice-hero.is-recording')).toBeVisible()
  await page.waitForTimeout(1400)
  const transcription = page.waitForResponse(response => response.url().endsWith('/api/voice/transcribe'))
  await page.getByRole('button', { name: copy.finishRecording[0] }).click()
  const recording = await transcription
  expect(recording.status()).toBe(200)
  expect(recording.request().headers()['content-type']).toBe('audio/wav')
  await expect(page.getByRole('group', { name: copy.hearing[0] })).toContainText(guQuestion)
  let speechCalls = 0
  page.on('request', request => { if (request.url().endsWith('/api/voice/speak')) speechCalls += 1 })
  const speech = page.waitForResponse(response => response.url().endsWith('/api/voice/speak'))
  await page.getByRole('button', { name: copy.sendSpeech[0] }).click()
  await expect(page.getByRole('heading', { name: copy.generalAnswer[0] })).toBeVisible()
  await expect(page.getByText('જમા એટલે ખાતામાં પૈસા મૂકવા.')).toBeVisible()
  expect((await speech).headers()['content-type']).toContain('audio/wav')
  await expect(page.getByText(copy.speaking[0], { exact: true })).toBeVisible()
  await page.getByRole('button', { name: copy.slowPlayback[0] }).click()
  expect(speechCalls).toBe(1)
  const input = page.getByRole('textbox', { name: copy.input[0] })
  await input.fill('અને ઉપાડ?')
  await input.press('Enter')
  await expect(page.getByText('ઉપાડ એટલે ખાતામાંથી પૈસા કાઢવા.')).toBeVisible()
})

test('typed input shows processing, returns an answer through the dev proxy, and rejects foreign origins', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(development)
  await expect(page.getByText(copy.sarvamDisclosure[0])).toBeVisible()
  const denied = await page.request.post(development + '/api/ai/ask', {
    headers: { Origin: 'https://example.test', 'X-Jan-Request': '1' },
    data: { question: guQuestion, language: 'gu', history: [] },
  })
  expect(denied.status()).toBe(403)
  expect(await denied.json()).toEqual({ error: 'bad_origin' })

  await page.getByRole('button', { name: copy.typing[0] }).click()
  const input = page.getByRole('textbox', { name: copy.input[0] })
  await input.fill('hello')
  await input.press('Enter')
  await expect(page.getByText(copy.hello[0], { exact: true })).toBeVisible()

  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/ai/ask', async request => {
    await gate
    await request.continue()
  })
  await input.fill(guQuestion)
  await input.press('Enter')
  try {
    await expect(page.getByRole('status').filter({ hasText: copy.aiThinking[0] })).toBeVisible()
    await expect(page.locator('.mic-hero .work-spinner')).toBeVisible()
  } finally {
    release()
  }
  await expect(page.getByText('જમા એટલે ખાતામાં પૈસા મૂકવા.')).toBeVisible()
  await expect(page.getByRole('region', { name: copy.assistantTitle[0] })).toBeInViewport({ ratio: 1 })
  await expect(input).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: new RegExp(copy.try[0]) })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720)

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('region', { name: copy.assistantTitle[0] })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('live document displays a new notice from the consented upload and preserves the separate sample', async ({ page }) => {
  await page.goto(liveFixture)
  await expect(page.getByText(copy.sarvamDisclosure[0])).toBeVisible()
  await page.getByRole('combobox').selectOption('hi')
  await page.getByRole('button', { name: new RegExp(copy.showDocument[1]) }).click()
  await expect(page.getByText(copy.sample[1], { exact: true })).toBeVisible()
  await page.getByRole('button', { name: copy.liveDocument[1] }).click()
  await page.getByLabel(copy.fileOnly[1], { exact: true }).setInputFiles({
    name: 'fictional-notice.png', mimeType: 'image/png', buffer: await fictionalNotice(),
  })
  await expect(page.getByRole('img', { name: copy.docPreview[1] })).toBeVisible()
  const send = page.getByRole('button', { name: copy.docSend[1] })
  await expect(send).toBeDisabled()
  await page.getByRole('checkbox', { name: new RegExp(copy.docConsent[1]) }).check()
  const upload = page.waitForResponse(response => response.url().endsWith('/api/ai/document'))
  await send.click()
  const response = await upload
  expect(response.status()).toBe(200)
  expect(response.request().headers()['x-document-consent']).toBe('true')
  await expect(page.getByText(amount, { exact: true })).toBeVisible()
  await expect(page.getByText(due, { exact: true })).toBeVisible()
  await expect(page.getByText(copy.warning[1])).toBeVisible()
  const cases = await (await page.request.get(liveFixture + '/api/cases')).json()
  expect(cases.cases).toHaveLength(0)
})

test('Gujarati and Hindi judge demos show official guidance without a provider request', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  let paidQuestions = 0
  page.on('request', request => { if (request.url().endsWith('/api/ai/ask')) paidQuestions += 1 })
  const languages = page.getByRole('combobox')
  await expect(page.getByText(copy.languagesSoon[0], { exact: true }).last()).toBeVisible()
  await expect(page.locator('optgroup[disabled] option').first()).toHaveText('English')
  const demos = page.getByRole('region', { name: copy.demoQuestions[0] })
  await demos.getByRole('button', { name: new RegExp(demoQuestions[0].question.gu.slice(0, -1)) }).click()
  await expect(page.getByRole('heading', { name: copy.verifiedAnswer[0] })).toBeVisible()
  await expect(page.getByRole('link', { name: 'UIDAI · Aadhaar app FAQs' })).toBeInViewport({ ratio: 1 })
  await expect(demos).toBeInViewport({ ratio: 1 })
  await languages.selectOption('hi')
  await page.getByRole('region', { name: copy.demoQuestions[1] }).getByRole('button', { name: /KYC/ }).click()
  await expect(page.getByRole('link', { name: 'RBI · KYC FAQs' })).toBeVisible()
  await expect(page.getByText(/बैंक आपकी पहचान/)).toBeVisible()
  expect(paidQuestions).toBe(0)
})
