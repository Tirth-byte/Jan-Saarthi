import { z } from 'zod'

z.config({ jitless: true })

export const language = z.enum(['gu', 'hi'])
export type Language = z.infer<typeof language>

const place = z.string().trim().min(2).max(55).regex(/^[\p{L}\p{M} .'-]+$/u)
const calendarDate = z.iso.date()
export const intake = z.object({
  state: place,
  district: place,
  date: calendarDate.refine(value => value <= today(), 'future-date'),
  insurance: z.enum(['yes', 'no', 'unknown']),
  damage: z.enum(['local', 'widespread', 'harvested', 'unknown']),
  notified: z.enum(['yes', 'no', 'unknown']),
}).strict()
export type Intake = z.infer<typeof intake>
export const fields = ['state', 'district', 'date', 'insurance', 'damage', 'notified'] as const
export type Field = typeof fields[number]

export function today(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export const step = z.enum(['prepare', 'report', 'followup', 'referral'])
export type Step = z.infer<typeof step>
export const document = z.enum(['policy', 'plot', 'identity', 'photo'])
export type Document = z.infer<typeof document>
export const requiredDocuments: Document[] = ['policy', 'plot', 'identity']

export type Source = { title: string; url: string }
export const sources: Source[] = [
  { title: 'PMFBY Operational Guidelines 2023 · §21.5', url: 'https://pmfby.amnex.co.in/pmfby/pdf/operational_guidelines_pmfby.pdf#page=103' },
  { title: 'PMFBY · Crop Loss Reporting and KRPH', url: 'https://pmfby.gov.in/claimProcess' },
]

export const createCase = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('crop'), consent: z.literal(true), language, intake }).strict(),
  z.object({ kind: z.literal('bank'), consent: z.literal(true), language, understood: z.literal(true) }).strict(),
])
export type CreateCase = z.infer<typeof createCase>
type CaseInput = Omit<Extract<CreateCase, { kind: 'crop' }>, 'consent'> | Omit<Extract<CreateCase, { kind: 'bank' }>, 'consent'>

export type Case = CaseInput & {
  consent: boolean
  id: string
  version: number
  createdAt: string
  updatedAt: string
  completed: Step[]
  documents: Partial<Record<Document, 'ready' | 'missing'>>
}

export const caseAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('document'), document, status: z.enum(['ready', 'missing']) }).strict(),
  z.object({ type: z.literal('complete'), step }).strict(),
  z.object({ type: z.literal('language'), language }).strict(),
])
export type CaseAction = z.infer<typeof caseAction>
export const mutation = z.object({ id: z.uuid(), version: z.number().int().min(0), action: caseAction }).strict()
export type Mutation = z.infer<typeof mutation>

export function newCase(id: string, input: CaseInput & { consent: boolean }, time: string): Case {
  return { ...input, id, version: 0, createdAt: time, updatedAt: time, completed: [], documents: {} }
}

export function route(answers: Intake) {
  return answers.insurance === 'yes' && answers.damage === 'local' && answers.notified === 'yes' ? 'insured' : 'referral'
}

export function steps(record: Case): Step[] {
  if (record.kind !== 'crop') return []
  return route(record.intake) === 'insured' ? ['prepare', 'report', 'followup'] : ['referral']
}

export function currentStep(record: Case) {
  return steps(record).find(item => !record.completed.includes(item))
}

export class WorkflowError extends Error {
  constructor(public code: 'out_of_order' | 'missing_documents' | 'version_conflict' | 'duplicate_operation') {
    super(code)
  }
}

export function transition(record: Case, change: Mutation, time: string): Case {
  if (record.version !== change.version) throw new WorkflowError('version_conflict')
  const action = change.action
  const next = { ...record, version: record.version + 1, updatedAt: time }
  if (action.type === 'language') return { ...next, language: action.language }
  if (action.type === 'document') {
    if (currentStep(record) !== 'prepare') throw new WorkflowError('out_of_order')
    return { ...next, documents: { ...record.documents, [action.document]: action.status } }
  }
  if (currentStep(record) !== action.step) throw new WorkflowError('out_of_order')
  if (action.step === 'prepare' && requiredDocuments.some(item => record.documents[item] !== 'ready')) {
    throw new WorkflowError('missing_documents')
  }
  return { ...next, completed: [...record.completed, action.step] }
}
