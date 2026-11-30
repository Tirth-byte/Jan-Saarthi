import sharp from 'sharp'
import { maxAudioBytes, maxImageBytes, sampleRate } from '../shared/assistant.js'

const types: Record<string, string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

export async function documentImage(data: unknown, mime?: string) {
  if (!Buffer.isBuffer(data) || data.length < 12 || data.length > maxImageBytes) return
  const signature = data[0] === 255 && data[1] === 216 && data[2] === 255 ? 'jpeg'
    : data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'png'
      : data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : ''
  if (!signature || types[signature] !== mime) return
  try {
    const image = sharp(data, { limitInputPixels: 28_000_000, failOn: 'warning' })
    const meta = await image.metadata()
    if (meta.format !== signature || !meta.width || !meta.height || (meta.pages ?? 1) > 1 ||
      Math.min(meta.width, meta.height) < 120 || Math.max(meta.width, meta.height) > 8000) return
    return await image.autoOrient().resize({ width: 1900, height: 1900, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: 'white' }).jpeg({ quality: 85 }).toBuffer()
  } catch {
    return
  }
}

export function isRecording(data: unknown): data is Buffer {
  if (!Buffer.isBuffer(data) || data.length < 44 + sampleRate / 3 * 2 || data.length > maxAudioBytes || data.length % 2) return false
  return data.toString('ascii', 0, 4) === 'RIFF' &&
    data.readUInt32LE(4) === data.length - 8 &&
    data.toString('ascii', 8, 16) === 'WAVEfmt ' &&
    data.readUInt32LE(16) === 16 &&
    data.readUInt16LE(20) === 1 && data.readUInt16LE(22) === 1 &&
    data.readUInt32LE(24) === sampleRate && data.readUInt32LE(28) === sampleRate * 2 &&
    data.readUInt16LE(32) === 2 && data.readUInt16LE(34) === 16 &&
    data.toString('ascii', 36, 40) === 'data' && data.readUInt32LE(40) === data.length - 44
}
