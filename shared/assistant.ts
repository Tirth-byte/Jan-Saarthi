import { z } from 'zod'
import { language } from './workflow.js'

export const maxImageBytes = 5 * 1024 * 1024
export const maxAudioSeconds = 20
export const sampleRate = 16000
export const maxAudioBytes = 44 + maxAudioSeconds * sampleRate * 2
export const maxQuestion = 600
export const maxSpeech = 750
export const maxTurns = 3
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'] as const

export const askInput = z.object({
  language,
  question: z.string().trim().min(1).max(maxQuestion),
  history: z.array(z.object({
    question: z.string().min(1).max(maxQuestion),
    answer: z.string().min(1).max(maxSpeech),
  }).strict()).max(maxTurns),
}).strict()
export type AskInput = z.infer<typeof askInput>

export type Answer = {
  kind: 'general' | 'verified' | 'referral' | 'welcome'
  text: string
  sources: { title: string; url: string }[]
  next?: 'crop'
}

const excerpt = z.string().trim().min(1).max(180)
export const documentResult = z.object({
  readability: z.enum(['clear', 'partial', 'unreadable']),
  type: z.string().trim().max(80),
  purpose: z.string().trim().max(240),
  extractedText: z.string().trim().max(2600),
  dates: z.array(excerpt).max(6),
  amounts: z.array(excerpt).max(6),
  actions: z.array(excerpt).max(6),
  explanation: z.string().trim().max(480),
  uncertainty: z.array(excerpt).max(5),
}).strict()
export type DocumentResult = z.infer<typeof documentResult>

export const speakInput = z.object({ language, text: z.string().trim().min(1).max(maxSpeech) }).strict()
export type SpeakInput = z.infer<typeof speakInput>
export const transcriptResult = z.object({
  text: z.string().trim().min(1).max(maxQuestion),
  language: z.string().max(24).nullable(),
}).strict()
export type Transcript = z.infer<typeof transcriptResult>
export type Capabilities = { questions: boolean; documents: boolean; recognition: boolean; playback: boolean }
