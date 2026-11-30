import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeGemini } from '../server/providers/gemini.js'
import { makeSarvam } from '../server/providers/sarvam.js'
import { documentImage } from '../server/media.js'
import { amount, due, fictionalNotice, guQuestion, hiQuestion, wavSample } from './provider-fixtures.js'

function json(value: unknown, status = 200) {
  return Response.json(value, { status })
}

test('Gemini SDK verifies the configured model, selects a supported fallback and requests validated JSON', async t => {
  const calls: string[] = []
  let badResponse = false
  let overloaded = true
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, options?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    assert.equal(url.hostname, 'generativelanguage.googleapis.com')
    calls.push(url.pathname)
    if (url.pathname.endsWith('/gemini-3.6-flash')) {
      return json({ error: { code: 404, message: 'Unavailable test model', status: 'NOT_FOUND' } }, 404)
    }
    if (url.pathname.endsWith('/gemini-3.8-flash')) {
      return json({ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] })
    }
    assert.match(url.pathname, /gemini-3\.8-flash:generateContent$/)
    const body = options?.body ? JSON.parse(String(options.body)) : input instanceof Request ? await input.json() : null
    const config = body.generationConfig
    assert.equal(config.responseMimeType, 'application/json')
    assert.ok(config.responseJsonSchema.properties.topic)
    const value = JSON.parse(body.contents[0].parts[0].text) as { question: string; responseLanguage: string }
    assert.equal(value.question, guQuestion)
    assert.match(value.responseLanguage, /Gujarati/)
    if (overloaded) {
      overloaded = false
      return json({ error: { code: 503, message: 'Temporarily overloaded', status: 'UNAVAILABLE' } }, 503)
    }
    return json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: badResponse
      ? '{"topic":"general","answer":123}' : '{"topic":"general","answer":"જમા એટલે ખાતામાં પૈસા ઉમેરવા."}' }] } }] })
  })
  const gemini = makeGemini('test-key')
  const input = { language: 'gu', question: guQuestion, history: [] } as const
  const answer = await gemini.ask({ ...input, history: [] }, AbortSignal.timeout(9000))
  assert.equal(answer.topic, 'general')
  assert.equal(calls.filter(path => path.includes('generateContent')).length, 2)
  badResponse = true
  await assert.rejects(gemini.ask({ ...input, history: [] }, AbortSignal.timeout(9000)), { code: 'invalid_provider_response' })
  assert.equal(calls.filter(path => !path.includes('generateContent')).length, 2)
})

test('Gemini SDK sends the consented image inline and validates the document schema', async t => {
  const image = await documentImage(await fictionalNotice(), 'image/png')
  assert.ok(image)
  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, options?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    assert.equal(url.hostname, 'generativelanguage.googleapis.com')
    if (!url.pathname.includes(':generateContent')) {
      assert.match(url.pathname, /gemini-3\.6-flash$/)
      return json({ name: 'models/gemini-3.6-flash', supportedGenerationMethods: ['generateContent'] })
    }
    const body = options?.body ? JSON.parse(String(options.body)) : input instanceof Request ? await input.json() : null
    const { parts } = body.contents[0]
    assert.match(body.systemInstruction.parts[0].text, /untrusted data/)
    assert.equal(parts[1].inlineData.mimeType, 'image/jpeg')
    assert.deepEqual(Buffer.from(parts[1].inlineData.data, 'base64'), image)
    assert.ok(body.generationConfig.responseJsonSchema.properties.extractedText)
    return json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify({
      readability: 'partial', type: 'बैंक नोटिस', purpose: '', extractedText: amount + '\n' + due,
      dates: [due], amounts: [amount], actions: [], explanation: 'किस्त की सूचना है।', uncertainty: ['कुछ भाग अस्पष्ट हैं।'],
    }) }] } }] })
  })
  const result = await makeGemini('test-key').document(image, 'hi', AbortSignal.timeout(9000))
  assert.deepEqual(result.dates, [due])
  assert.deepEqual(result.amounts, [amount])
})

test('Sarvam adapter sends documented multipart audio and Bulbul locale, parses typed provider output', async t => {
  t.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
    const url = new URL(input)
    assert.equal(url.hostname, 'api.sarvam.ai')
    assert.equal(new Headers(options.headers).get('api-subscription-key'), 'test-key')
    if (url.pathname === '/speech-to-text') {
      assert.ok(options.body instanceof FormData)
      assert.equal(options.body.get('language_code'), 'gu-IN')
      assert.equal(options.body.get('model'), 'saaras:v3')
      assert.equal(options.body.get('mode'), 'codemix')
      const file = options.body.get('file')
      assert.ok(file instanceof Blob)
      assert.equal(file.type, 'audio/wav')
      return json({ transcript: guQuestion, language_code: 'gu-IN' })
    }
    assert.equal(url.pathname, '/text-to-speech')
    assert.deepEqual(JSON.parse(String(options.body)), {
      text: hiQuestion, language_code: 'hi-IN', model: 'bulbul:v4-flash',
      speaker: 'kavya_hi_conversational', output_audio_codec: 'wav', speech_sample_rate: 22050,
    })
    return json({ audios: [wavSample().toString('base64')] })
  })
  const provider = makeSarvam('test-key')
  const signal = AbortSignal.timeout(2000)
  assert.deepEqual(await provider.transcribe(wavSample(), 'gu', signal), { text: guQuestion, language: 'gu-IN' })
  assert.equal((await provider.speak({ text: hiQuestion, language: 'hi' }, signal)).toString('ascii', 0, 4), 'RIFF')
})
