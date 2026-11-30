import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { copy, damageOptions, documentLabels, questions, stepTitle } from '../src/copy'

const gu = (key: keyof typeof copy) => copy[key][0]
const hi = (key: keyof typeof copy) => copy[key][1]

async function submit(page: Page, value: string) {
  const input = page.getByRole('textbox', { name: gu('input') })
  await input.fill(value)
  await input.press('Enter')
}

async function confirm(page: Page) {
  await page.getByRole('button', { name: gu('confirm'), exact: true }).click()
}

async function intake(page: Page) {
  await page.getByRole('button', { name: new RegExp(gu('crop')) }).click()
  await expect(page.getByText(gu('stepCount').replace('{current}', '1').replace('{total}', '5'))).toBeVisible()
  await expect(page.getByRole('link', { name: gu('report') })).toHaveAttribute('href', 'tel:14447')
  await submit(page, 'Mahrashtra')
  await page.getByRole('button', { name: gu('correct') }).click()
  await submit(page, 'મહારાષ્ટ્ર')
  await confirm(page)
  await submit(page, 'નાશિક')
  await confirm(page)
  await page.getByLabel(questions.date[0]).fill('2025-08-11')
  await page.getByRole('button', { name: gu('send'), exact: true }).click()
  await confirm(page)
  await page.getByRole('button', { name: gu('yes'), exact: true }).click()
  await confirm(page)
  await page.getByRole('button', { name: damageOptions.local[0], exact: true }).click()
  await confirm(page)
  await expect(page.getByText(gu('stepCount').replace('{current}', '6').replace('{total}', '6'))).toBeVisible()
  await page.getByRole('button', { name: gu('yes'), exact: true }).click()
  await confirm(page)
  await expect(page.getByRole('heading', { name: gu('cropConsent') })).toBeVisible()
}

test('crop case goes from consent through checklist, voice command protection, refresh and Gujarati print', async ({ page }) => {
  await page.addInitScript(() => {
    class RecognitionStub extends EventTarget {
      onstart?: () => void
      onresult?: (event: { results: { transcript: string }[][] }) => void
      start() { this.onstart?.() }
      abort() {}
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: class extends RecognitionStub {
      start() {
        super.start()
        window.addEventListener('test-transcript', event => {
          this.onresult?.({ results: [[{ transcript: (event as CustomEvent<string>).detail }]] })
        }, { once: true })
      }
    } })
    window.print = () => { document.documentElement.setAttribute('data-printed', 'true') }
  })

  async function speak(text: string) {
    await page.getByRole('button', { name: gu('tap'), exact: true }).click()
    await expect(page.getByText(gu('listening'), { exact: true })).toBeVisible()
    await page.evaluate(value => window.dispatchEvent(new CustomEvent('test-transcript', { detail: value })), text)
    await expect(page.getByRole('button', { name: gu('tap'), exact: true })).toBeVisible()
  }

  await page.goto('/')
  await speak(gu('example'))
  await expect(page.getByRole('heading', { name: questions.state[0] })).toBeVisible()
  await page.getByRole('button', { name: gu('back') }).click()
  await intake(page)
  const before = await (await page.request.get('/api/cases')).json()
  expect(before.cases).toHaveLength(0)
  await page.getByRole('button', { name: gu('save') }).click()
  await expect(page.getByRole('heading', { name: stepTitle.prepare[0] })).toBeVisible()
  await expect(page.getByRole('button', { name: gu('done'), exact: true })).toBeDisabled()
  await speak('મારી પાસે દસ્તાવેજ નથી')
  await expect(page.getByRole('main').getByText(gu('missingHelp')).first()).toBeVisible()
  await page.getByRole('listitem').filter({ hasText: documentLabels.policy[0] }).getByRole('button', { name: gu('missing') }).click()
  await expect(page.getByRole('button', { name: gu('done'), exact: true })).toBeDisabled()
  for (const title of [documentLabels.policy[0], documentLabels.plot[0], documentLabels.identity[0]]) {
    await page.getByRole('listitem').filter({ hasText: title }).getByRole('button', { name: gu('ready') }).click()
  }
  await page.getByText(gu('photo'), { exact: false }).first().click()
  const imageInput = page.locator('input[type="file"]')
  await imageInput.setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('not an image') })
  await expect(page.getByText(gu('photoError'))).toBeVisible()
  const png = await page.evaluate(() => document.createElement('canvas').toDataURL('image/png').split(',')[1])
  await imageInput.setInputFiles({ name: 'crop.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await expect(page.getByRole('img', { name: gu('photoAlt') })).toBeVisible()
  await page.getByRole('button', { name: gu('photoClear') }).click()
  await speak('થઈ ગયું')
  await speak('થઈ ગયું')
  await expect(page.getByRole('heading', { name: stepTitle.prepare[0] })).toBeVisible()
  await speak('હા')
  await expect(page.getByRole('heading', { name: stepTitle.report[0] })).toBeVisible()
  await expect(page.getByText(gu('synced'), { exact: true })).toBeVisible()
  await page.getByRole('button', { name: gu('pause') }).click()
  await page.reload()
  await page.getByRole('button', { name: new RegExp(gu('cases')) }).click()
  await page.getByRole('button', { name: gu('resume') }).click()
  await expect(page.getByRole('heading', { name: stepTitle.report[0] })).toBeVisible()
  await page.locator('.language-trigger').click()
  await page.getByRole('option', { name: /Hindi/ }).click()
  await expect(page.getByRole('heading', { name: stepTitle.report[1] })).toBeVisible()
  await expect(page.getByText(hi('synced'), { exact: true })).toBeVisible()
  await page.getByRole('button', { name: hi('done'), exact: true }).click()
  await page.getByRole('button', { name: hi('done'), exact: true }).click()
  await expect(page.getByRole('heading', { name: hi('finished') })).toBeVisible()
  await page.getByRole('button', { name: hi('print') }).click()
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'true')
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText('આ સત્તાવાર અરજી નથી.')).toBeVisible()
  await expect(page.getByText('નાશિક', { exact: false })).toBeVisible()
  await expect(page.getByText('સત્તાવાર સ્ત્રોત', { exact: true })).toBeVisible()
})

test('bank notice is fictional, checks safe understanding, and only saves with consent', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined })
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined })
  })
  await page.goto('/')
  await page.getByRole('button', { name: gu('tap'), exact: true }).click()
  await expect(page.getByText(gu('unavailable'))).toBeVisible()
  await expect(page.getByRole('textbox', { name: gu('input') })).toBeFocused()
  await page.locator('.language-trigger').click()
  await page.getByRole('option', { name: /Hindi/ }).click()
  await page.getByRole('button', { name: new RegExp(hi('showDocument')) }).click()
  await expect(page.getByText(hi('sample'), { exact: true })).toBeVisible()
  await page.getByRole('article').getByRole('button', { name: hi('explain') }).click()
  await expect(page.getByRole('heading', { name: hi('bankSays') })).toBeFocused()
  await expect(page.getByRole('heading', { name: hi('bankNext') })).toBeVisible()
  await expect(page.getByText(hi('warning'))).toBeVisible()
  await page.getByRole('button', { name: hi('printedLink') }).click()
  await expect(page.getByText(hi('wrong'))).toBeVisible()
  await page.getByRole('button', { name: hi('branch') }).click()
  const before = await (await page.request.get('/api/cases')).json()
  expect(before.cases).toHaveLength(0)
  await page.getByRole('button', { name: hi('continueNoSave') }).click()
  await expect(page.getByText(hi('bankFinished'))).toBeVisible()
  const declined = await (await page.request.get('/api/cases')).json()
  expect(declined.cases).toHaveLength(0)
  await page.getByRole('button', { name: /Jan Saarthi/ }).click()
  await page.getByRole('button', { name: new RegExp(hi('showDocument')) }).click()
  await page.getByRole('button', { name: hi('explain') }).click()
  await page.getByRole('button', { name: hi('branch') }).click()
  await page.getByRole('button', { name: hi('save') }).click()
  await expect(page.getByText(hi('synced'))).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: new RegExp(hi('cases')) }).click()
  await expect(page.getByRole('heading', { name: hi('bank'), exact: true })).toBeVisible()
  await page.getByRole('button', { name: hi('remove') }).click()
  await page.getByRole('button', { name: hi('remove'), exact: true }).click()
  await expect(page.getByText(hi('empty'))).toBeVisible()
  await expect.poll(async () => (await (await page.request.get('/api/cases')).json()).cases.length).toBe(0)
})

test('production app shell and queued case changes survive a mobile offline reload', async ({ page, context }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }))
  })
  await intake(page)
  await page.getByRole('button', { name: gu('save') }).click()
  await expect(page.getByText(gu('synced'), { exact: true })).toBeVisible()
  await context.setOffline(true)
  await page.getByRole('listitem').filter({ hasText: documentLabels.policy[0] }).getByRole('button', { name: gu('ready') }).click()
  await expect(page.getByText(gu('pending'))).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: new RegExp(gu('cases')) }).click()
  await page.getByRole('button', { name: gu('resume') }).click()
  await expect(page.getByRole('listitem').filter({ hasText: documentLabels.policy[0] }).getByRole('button', { name: gu('ready') })).toHaveAttribute('aria-pressed', 'true')
  await context.setOffline(false)
  await expect(page.getByText(gu('synced'), { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
})
