import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createCase, currentStep, intake, newCase, requiredDocuments, route, transition, WorkflowError } from '../shared/workflow.js'
import type { CaseAction, CreateCase, Intake } from '../shared/workflow.js'
import { asDate, intent, parseAnswer, understanding } from '../src/intents.js'

const answers: Intake = {
  state: 'Maharashtra', district: 'Nashik', date: '2025-08-11', insurance: 'yes', damage: 'local', notified: 'yes',
}
const time = '2025-08-12T00:00:00.000Z'
const crop: CreateCase = { kind: 'crop', consent: true, language: 'gu', intake: answers }

test('the guided workflow requires checklist details, preserves order, and rejects repeated Done', () => {
  let item = newCase(randomUUID(), crop, time)
  const action = (job: CaseAction) => transition(item, { id: randomUUID(), version: item.version, action: job }, time)
  assert.equal(currentStep(item), 'prepare')
  assert.throws(() => action({ type: 'complete', step: 'report' }), new WorkflowError('out_of_order'))
  item = action({ type: 'document', document: 'policy', status: 'missing' })
  assert.throws(() => action({ type: 'complete', step: 'prepare' }), new WorkflowError('missing_documents'))
  for (const document of requiredDocuments) item = action({ type: 'document', document, status: 'ready' })
  const done = { id: randomUUID(), version: item.version, action: { type: 'complete', step: 'prepare' } } as const
  item = transition(item, done, time)
  assert.equal(currentStep(item), 'report')
  assert.throws(() => transition(item, done, time), new WorkflowError('version_conflict'))
  assert.throws(() => action(done.action), new WorkflowError('out_of_order'))
  item = action({ type: 'language', language: 'hi' })
  assert.equal(item.language, 'hi')
  item = action({ type: 'complete', step: 'report' })
  item = action({ type: 'complete', step: 'followup' })
  assert.equal(currentStep(item), undefined)
  assert.deepEqual(item.completed, ['prepare', 'report', 'followup'])
})

test('only the supported insured route gets the localized-loss steps', () => {
  assert.equal(route(answers), 'insured')
  for (const variation of [{ damage: 'widespread' }, { damage: 'harvested' }, { insurance: 'no' }, { notified: 'unknown' }] as const) {
    const input = { ...answers, ...variation }
    assert.equal(route(input), 'referral')
    const item = newCase(randomUUID(), { ...crop, intake: input }, time)
    assert.equal(currentStep(item), 'referral')
  }
})

test('validation demands positive consent, understanding, required fields, and a valid past or current India date', () => {
  assert.equal(createCase.safeParse({ ...crop, consent: false }).success, false)
  assert.equal(createCase.safeParse({ kind: 'bank', consent: true, language: 'hi', understood: false }).success, false)
  assert.equal(intake.safeParse({ ...answers, district: '' }).success, false)
  assert.equal(intake.safeParse({ ...answers, date: '2025-02-30' }).success, false)
  assert.equal(intake.safeParse({ ...answers, date: '2999-01-01' }).success, false)
})

test('recognition intent and date parsing support Gujarati, Hindi, and English', () => {
  assert.equal(intent('વરસાદથી મારા પાકને નુકસાન થયું છે.'), 'crop')
  assert.equal(intent('पिछले हफ्ते बारिश से मेरी फ़सल खराब हुई।'), 'crop')
  assert.equal(intent("I've done this."), 'done')
  assert.equal(intent('દસ્તાવેજ નથી'), 'missing')
  assert.equal(intent('गाइड प्रिंट करो'), 'print')
  assert.equal(intent('ધીમે બોલો'), 'slow')
  assert.equal(asDate('૧૧/૦૮/૨૦૨૫'), '2025-08-11')
  assert.equal(asDate('११/०८/२०२५'), '2025-08-11')
  assert.equal(asDate('૧૧મી ઓગસ્ટ ૨૦૨૫'), '2025-08-11')
  assert.equal(asDate('11 अगस्त 2025'), '2025-08-11')
  assert.equal(parseAnswer('date', 'कल').success, false)
  assert.equal(understanding('बैंक की आधिकारिक शाखा'), 'correct')
  assert.equal(understanding('अनजान लिंक'), 'wrong')
})
