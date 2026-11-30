import { maxAudioSeconds, sampleRate } from '../shared/assistant'

export const canRecord = () => window.isSecureContext && typeof navigator.mediaDevices?.getUserMedia === 'function' &&
  typeof MediaRecorder === 'function' && typeof OfflineAudioContext === 'function'

export function capture(signal: AbortSignal, started: (finish: () => void) => void): Promise<Blob> {
  return new Promise((resolve, reject) => {
    void navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true }, video: false }).then(stream => {
      const release = () => { for (const track of stream.getTracks()) track.stop() }
      if (signal.aborted) { release(); reject(signal.reason); return }
      let recorder: MediaRecorder
      try { recorder = new MediaRecorder(stream) }
      catch (error) { release(); reject(error); return }
      const chunks: Blob[] = []
      const finish = () => { if (recorder.state !== 'inactive') recorder.stop() }
      const abort = () => { finish(); release(); reject(signal.reason) }
      const timer = setTimeout(finish, maxAudioSeconds * 1000)
      const cleanup = () => {
        clearTimeout(timer)
        signal.removeEventListener('abort', abort)
        release()
      }
      signal.addEventListener('abort', abort, { once: true })
      recorder.ondataavailable = event => { if (event.data.size && !signal.aborted) chunks.push(event.data) }
      recorder.onerror = () => { cleanup(); reject(new Error('recording_error')) }
      recorder.onstop = () => {
        cleanup()
        if (!signal.aborted) resolve(new Blob(chunks, { type: recorder.mimeType }))
      }
      try {
        recorder.start()
        started(finish)
      } catch (error) {
        cleanup()
        reject(error)
      }
    }).catch(reject)
  })
}

export async function encodeWav(recording: Blob): Promise<Blob> {
  if (!recording.size) throw new Error('silent_recording')
  const context = new OfflineAudioContext(1, 1, sampleRate)
  const decoded = await context.decodeAudioData(await recording.arrayBuffer())
  const frames = Math.min(decoded.length, sampleRate * maxAudioSeconds)
  if (frames < sampleRate / 3) throw new Error('silent_recording')
  const buffer = new ArrayBuffer(44 + frames * 2)
  const view = new DataView(buffer)
  const ascii = (offset: number, text: string) => {
    for (let index = 0; index < text.length; index += 1) view.setUint8(offset + index, text.charCodeAt(index))
  }
  ascii(0, 'RIFF')
  view.setUint32(4, buffer.byteLength - 8, true)
  ascii(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, frames * 2, true)
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, index) => decoded.getChannelData(index))
  let energy = 0
  for (let index = 0; index < frames; index += 1) {
    let value = 0
    for (const channel of channels) value += channel[index]
    value = Math.max(-1, Math.min(1, value / channels.length))
    energy += value * value
    view.setInt16(44 + index * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true)
  }
  if (Math.sqrt(energy / frames) < 0.001) throw new Error('silent_recording')
  return new Blob([buffer], { type: 'audio/wav' })
}
