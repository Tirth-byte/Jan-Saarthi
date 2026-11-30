import { intake, today } from '../shared/workflow'
import type { Document, Field } from '../shared/workflow'

export const clean = (value: string) => value.normalize('NFC').trim().toLowerCase().replace(/[.!?।,]/g, '').replace(/\s+/g, ' ')
const matches = (text: string, pattern: RegExp) => pattern.test(clean(text))

export function intent(text: string) {
  if (matches(text, /^(repeat|say that again|ફરી કહો|ફરી સાંભળો|फिर कहो|दोहराओ|फिर से बोलो)$/u)) return 'repeat'
  if (matches(text, /speak slowly|ધીમે (બોલો|કહો)|धीरे (बोलो|बोलिए)/u)) return 'slow'
  if (matches(text, /^(stop|અટકાવો|બંધ કરો|रुको|रोकें)$/u)) return 'stop'
  if (matches(text, /^(go back|પાછા જાઓ|પાછા|वापस जाओ|पीछे जाओ)$/u)) return 'back'
  if (matches(text, /continue my case|my cases|મારા કેસ|કેસ ચાલુ રાખો|मामला जारी|मेरे मामले/u)) return 'cases'
  if (matches(text, /print.*guide|માર્ગદર્શિકા છાપો|गाइड प्रिंट/u)) return 'print'
  if (matches(text, /change language|ભાષા બદલો|भाषा बदल/u)) return 'language'
  if (matches(text, /i don.t have|દસ્તાવેજ નથી|મારી પાસે.*નથી|નથી મારી પાસે|दस्तावेज़? नहीं|मेरे पास.*नहीं/u)) return 'missing'
  if (matches(text, /^(done|i.ve done this|i have done this|થઈ ગયું|કરી દીધું|हो गया|कर लिया)$/u)) return 'done'
  if (matches(text, /^(help me|help|મદદ કરો|મદદ|मदद करो|मदद करें)$/u)) return 'help'
  if (matches(text, /^(hi|hey|hello|namaste|નમસ્તે|નમસ્કાર|હેલો|नमस्ते|नमस्कार|हेलो)$/u)) return 'hello'
  if (matches(text, /explain this|explain.*notice|પત્ર સમજાવો|દસ્તાવેજ બતાવો|पत्र समझा|नोटिस समझा|समझाओ/u)) return 'bank'
  if (matches(text, /crop|પાક|વરસાદ|फ़सल|फसल|बारिश|जलभराव/u)) return 'crop'
}

export function yesNo(text: string) {
  if (matches(text, /^(yes|ok|okay|confirm|હા|સાચું|હા સાચું|हाँ|हां|सही|जी हाँ)$/u)) return 'yes'
  if (matches(text, /^(no|ના|નહીં|નથી|नहीं|नही|ना)$/u)) return 'no'
  if (matches(text, /^(unknown|not sure|i don.t know|ખબર નથી|પતા નથી|पता नहीं|मालूम नहीं)$/u)) return 'unknown'
}

const spokenMonths = [
  /^(જાન્યુઆરી|जनवरी|jan(?:uary)?)$/u,
  /^(ફેબ્રુઆરી|फ़रवरी|फरवरी|feb(?:ruary)?)$/u,
  /^(માર્ચ|मार्च|march|mar)$/u,
  /^(એપ્રિલ|अप्रैल|april|apr)$/u,
  /^(મે|मई|may)$/u,
  /^(જૂન|जून|june|jun)$/u,
  /^(જુલાઈ|जुलाई|july|jul)$/u,
  /^(ઑગસ્ટ|ઓગસ્ટ|अगस्त|aug(?:ust)?)$/u,
  /^(સપ્ટેમ્બર|सितंबर|सितम्बर|sep(?:tember)?)$/u,
  /^(ઑક્ટોબર|ઓક્ટોબર|अक्टूबर|अक्तूबर|oct(?:ober)?)$/u,
  /^(નવેમ્બર|नवंबर|नवम्बर|nov(?:ember)?)$/u,
  /^(ડિસેમ્બર|दिसंबर|दिसम्बर|dec(?:ember)?)$/u,
]

export function asDate(value: string) {
  const text = clean(value).replace(/[૦-૯०-९]/g, digit => String(digit.charCodeAt(0) % 16 - 6))
  if (/^(today|આજે|आज)$/u.test(text)) return today()
  if (/^(yesterday|ગઈકાલે|बीते कल|कल हुआ)$/u.test(text)) return today(new Date(Date.now() - 86400000))
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  const parts = text.match(/^(\d{1,2})[ /-](\d{1,2})[ /-](\d{4})$/)
  if (parts) return `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}`
  const spoken = text.match(/^(\d{1,2})(?:મી|લી|जी|वीं|st|nd|rd|th)? ([\p{L}\p{M}]+) (\d{4})$/u)
  if (spoken) {
    const month = spokenMonths.findIndex(pattern => pattern.test(spoken[2]))
    if (month >= 0) return `${spoken[3]}-${String(month + 1).padStart(2, '0')}-${spoken[1].padStart(2, '0')}`
  }
  return text
}

export function parseAnswer(field: Field, raw: string) {
  let value: string | undefined = raw.trim()
  if (field === 'insurance' || field === 'notified') value = yesNo(raw)
  if (field === 'date') value = asDate(raw)
  if (field === 'damage') {
    if (yesNo(raw) === 'unknown') value = 'unknown'
    else if (matches(raw, /widespread|વિસ્તારભર|पूरे क्षेत्र|व्यापक/u)) value = 'widespread'
    else if (matches(raw, /harvest|લણણી|कटाई/u)) value = 'harvested'
    else if (matches(raw, /local|પાણી ભરા|जलभराव|पानी भर/u)) value = 'local'
  }
  return intake.shape[field].safeParse(value)
}

export function understanding(text: string) {
  if (matches(text, /official|સત્તાવાર|શાખા|आधिकारिक|शाखा/u) && !matches(text, /unofficial|अनधिकृत|not (the )?(official|branch)|शाखा (में )?नहीं|શાખામાં નહીં/u)) return 'correct'
  if (matches(text, /link|લિંક|लिंक/u)) return 'wrong'
}

export function mentionedDocument(text: string): Document | undefined {
  if (matches(text, /application (id|number)|policy|અરજી નંબર|પોલિસી|आवेदन संख्या|पॉलिसी/u)) return 'policy'
  if (matches(text, /survey|acreage|સર્વે|વિસ્તારની વિગતો|सर्वे|रकबे/u)) return 'plot'
  if (matches(text, /mobile number|bank details|identity|મોબાઇલ નંબર|બેંકની વિગતો|मोबाइल नंबर|बैंक की जानकारी/u)) return 'identity'
  if (matches(text, /photo|ફોટો|तस्वीर|फ़ोटो/u)) return 'photo'
}
