import assert from 'node:assert/strict'
import { randomInt } from 'node:crypto'
import { test } from 'node:test'
import { documentImage } from '../server/media.js'
import { makeGemini } from '../server/providers/gemini.js'
import { makeSarvam } from '../server/providers/sarvam.js'
import { guQuestion, hiQuestion, fictionalNotice } from './provider-fixtures.js'

const geminiKey = process.env.GEMINI_API_KEY?.trim()
const sarvamKey = process.env.SARVAM_API_KEY?.trim()
const gemini = geminiKey ? makeGemini(geminiKey, process.env.GEMINI_MODEL?.trim() || undefined) : undefined
const sarvam = sarvamKey ? makeSarvam(sarvamKey, process.env.SARVAM_STT_MODEL?.trim() || undefined,
  process.env.SARVAM_SPEAKER?.trim() || undefined, process.env.SARVAM_TTS_MODEL?.trim() || undefined) : undefined
const deadline = () => AbortSignal.timeout(25000)

test('live Gemini selects an accessible model and answers new Gujarati and Hindi questions with a follow-up', {
  skip: !gemini && 'GEMINI_API_KEY is unavailable',
}, async () => {
  const gu = await gemini!.ask({ question: guQuestion, language: 'gu', history: [] }, deadline())
  assert.equal(gu.topic, 'general')
  assert.match(gu.answer, /[\u0a80-\u0aff]/u)
  const followUp = await gemini!.ask({ question: 'પહેલી વાતનું એક ઉદાહરણ આપી શકો?', language: 'gu', history: [{ question: guQuestion, answer: gu.answer }] }, deadline())
  assert.equal(followUp.topic, 'general')
  assert.match(followUp.answer, /[\u0a80-\u0aff]/u)
  const hi = await gemini!.ask({ question: hiQuestion, language: 'hi', history: [] }, deadline())
  assert.equal(hi.topic, 'general')
  assert.match(hi.answer, /[\u0900-\u097f]/u)
})

test('live Gemini extracts a new amount and date from a generated fictional bank notice', {
  skip: !gemini && 'GEMINI_API_KEY is unavailable',
}, async () => {
  const amount = new Intl.NumberFormat('en-IN').format(randomInt(4200, 9700))
  const day = randomInt(10, 26)
  const due = `${day} February 2027`
  const input = await documentImage(await fictionalNotice(amount, due), 'image/png')
  assert.ok(input)
  const result = await gemini!.document(input, 'hi', deadline())
  assert.notEqual(result.readability, 'unreadable')
  assert.ok(result.amounts.some(value => value.includes(amount)))
  assert.ok(result.dates.some(value => value.includes(due)))
  assert.match(result.explanation, /[\u0900-\u097f]/u)
})

test('live Sarvam generates Gujarati WAV and transcribes that Gujarati utterance', {
  skip: !sarvam && 'SARVAM_API_KEY is unavailable',
}, async () => {
  const input = process.env.SARVAM_TEST_AUDIO_FILE
    ? await import('node:fs/promises').then(fs => fs.readFile(process.env.SARVAM_TEST_AUDIO_FILE!))
    : await sarvam!.speak({ text: guQuestion, language: 'gu' }, deadline())
  assert.equal(input.toString('ascii', 0, 4), 'RIFF')
  const transcript = await sarvam!.transcribe(input, 'gu', deadline())
  assert.match(transcript.text, /[\u0a80-\u0aff]/u)
})

test('live Sarvam generates Hindi WAV', { skip: !sarvam && 'SARVAM_API_KEY is unavailable' }, async () => {
  const audio = await sarvam!.speak({ text: hiQuestion, language: 'hi' }, deadline())
  assert.equal(audio.toString('ascii', 0, 4), 'RIFF')
  assert.ok(audio.length > 1000)
})
