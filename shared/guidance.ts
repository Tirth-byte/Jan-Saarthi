import type { Answer } from './assistant.js'
import type { Language, Source } from './workflow.js'

type Localized = Record<Language, string>
type Guide = {
  matches: (question: string) => boolean
  text: Localized
  sources: Source[]
  demo?: { topic: Localized; question: Localized }
}

const uidai = { title: 'UIDAI · Aadhaar app FAQs', url: 'https://uidai.gov.in/en/aadhaar-app-faq' }
const aadhaarDocuments = { title: 'UIDAI · Accepted Aadhaar documents', url: 'https://uidai.gov.in/en/enrolment-and-updates?isFilter=false&source=documents&sourceTitle=Documents' }
const uidaiOnline = { title: 'UIDAI · Aadhaar online services', url: 'https://www.uidai.gov.in/en/aadhaar-online-services' }
const rbi = { title: 'RBI · KYC FAQs', url: 'https://rbi.org.in/SCRIPTs/FAQDisplay.aspx?Id=173' }
const npci = { title: 'NPCI · UPI FAQs', url: 'https://www.npci.org.in/what-we-do/upi/faqs' }
const npciSafety = { title: 'NPCI · Fraud awareness', url: 'https://www.npci.org.in/fraud-awareness' }
const pmKisan = { title: 'PM-Kisan · Know Your Status', url: 'https://pmkisan.gov.in/BeneficiaryStatus_New.aspx/' }
const myScheme = { title: 'Government of India · myScheme', url: 'https://www.myscheme.gov.in/' }

const aadhaar = /aadhaar|aadhar|adhar|આધાર|आधार/u
const bank = /\bbank\b|બેંક|બૅંક|बैंक/u
const bankAccount = /bank account|બેંકના ખાતા|બેંક ખાતા|बैंक खाते|बैंक अकाउंट/u
const name = /\bname\b|(?<![\p{L}\p{M}])નામ|नाम/u
const address = /\baddress\b|સરનામ|पता|पते/u
const change = /chang|updat|correct|बदल|सुधार|अपडेट|બદલ|સુધાર|અપડેટ/u
const kyc = /\bkyc\b|કેવાયસી|કે\s*વાય\s*સી|केवाईसी|के\s*वाई\s*सी/u
const upi = /\bupi\b|યુપીઆઈ|યુ\s*પી\s*આ[ઇઈ]|यूपीआई|यू\s*पी\s*आई/u
const kisan = /pm\s*-?\s*kisan|પીએમ\s*કિસાન|पी\s*एम\s*किसान|કિસાન સન્માન|किसान सम्मान/u
const status = /status|payment|instal?ment|કિસ્ત|હપ્ત|પૈસા|સ્થિતિ|સ્ટેટસ|ચુકવ|किस्त|स्थिति|स्टेटस|भुगतान|पैसे/u
const government = /government|\bscheme\b|yojana|subsidy|સરકાર|યોજના|સરકારી સહાય|સબસિડી|सरकार|योजना|सब्सिडी/u

const guides: Guide[] = [
  {
    matches: q => aadhaar.test(q) && name.test(q) && change.test(q) && !bankAccount.test(q),
    demo: { topic: { gu: 'આધાર', hi: 'आधार' }, question: { gu: 'આધાર કાર્ડમાં નામ કેવી રીતે બદલવું?', hi: 'आधार कार्ड में नाम कैसे बदलें?' } },
    text: {
      gu: 'આધારનું નામ બદલવા નજીકના આધાર સેવા કેન્દ્ર અથવા અધિકૃત આધાર અપડેટ કેન્દ્રમાં જાઓ. નવા નામ માટે UIDAI સ્વીકારે તે ઓળખ પુરાવાનો મૂળ દસ્તાવેજ સાથે લો. તમારી પરિસ્થિતિને લાગુ પડતા દસ્તાવેજો UIDAIની યાદીમાં તપાસો.',
      hi: 'आधार में नाम बदलने के लिए नज़दीकी आधार सेवा केंद्र या अधिकृत आधार अपडेट केंद्र जाएँ। नए नाम के लिए UIDAI की सूची में स्वीकार किया गया मूल पहचान प्रमाण साथ ले जाएँ। अपनी स्थिति के लिए स्वीकार किए जाने वाले दस्तावेज़ सूची में देखें।',
    },
    sources: [uidai, aadhaarDocuments],
  },
  {
    matches: q => aadhaar.test(q) && address.test(q) && change.test(q) && !bankAccount.test(q),
    text: {
      gu: 'માન્ય સરનામાના પુરાવા સાથે myAadhaar પોર્ટલ પર સરનામું બદલવાની સેવા વાપરો અથવા અધિકૃત આધાર કેન્દ્રમાં જાઓ. વિનંતીની રસીદ રાખો જેથી પછી તેની સ્થિતિ ચકાસી શકો.',
      hi: 'पते के मान्य प्रमाण के साथ myAadhaar पोर्टल पर पता अपडेट की सेवा चुनें या अधिकृत आधार केंद्र जाएँ। अनुरोध की रसीद रखें ताकि बाद में उसकी स्थिति देख सकें।',
    },
    sources: [uidaiOnline],
  },
  {
    matches: q => (kyc.test(q) && !kisan.test(q)) || (bankAccount.test(q) && (name.test(q) || address.test(q)) && change.test(q)),
    demo: { topic: { gu: 'બેંકિંગ', hi: 'बैंकिंग' }, question: { gu: 'મારી બેંકનું KYC કેવી રીતે અપડેટ કરું?', hi: 'अपनी बैंक का KYC कैसे अपडेट करूँ?' } },
    text: {
      gu: 'KYC એટલે બેંક તમારી ઓળખ અને વિગતોની ચકાસણી કરે છે. જો વિગતો બદલાઈ નથી અથવા માત્ર સરનામું બદલાયું છે, તો બેંકના અધિકૃત માધ્યમથી સ્વ-ઘોષણા આપી શકાય છે. બીજા ફેરફાર કે જરૂરી દસ્તાવેજો માટે બેંકની અધિકૃત એપ અથવા શાખામાં પૂછો. અજાણી મેસેજની લિંક ટાળો.',
      hi: 'KYC में बैंक आपकी पहचान और जानकारी की पुष्टि करता है। जानकारी में कोई बदलाव न हो या सिर्फ़ पता बदला हो तो बैंक के आधिकारिक माध्यम से स्व-घोषणा दी जा सकती है। दूसरे बदलावों या ज़रूरी दस्तावेज़ों के लिए बैंक की आधिकारिक ऐप या शाखा से पूछें। अनजान संदेश की लिंक से बचें।',
    },
    sources: [rbi],
  },
  {
    matches: q => upi.test(q) && /fail|pending|debit|stuck|refund|નિષ્ફળ|અટક|કપાય|કપાઈ|કટ|ફેલ|પેન્ડિંગ|रिफंड|फेल|फ़ेल|अटक|कट|लंबित|पेंडिंग|वापस/u.test(q),
    demo: { topic: { gu: 'ડિજિટલ ચુકવણી', hi: 'डिजिटल भुगतान' }, question: { gu: 'UPI ચુકવણી ફેલ થઈ અને પૈસા કપાયા. હવે શું કરું?', hi: 'UPI भुगतान फेल हुआ और पैसे कट गए। अब क्या करूँ?' } },
    text: {
      gu: 'UPI એપમાં ટ્રાન્ઝેક્શન ખોલીને સ્થિતિ તપાસો અને તેનો સંદર્ભ નંબર સાચવો. રકમ પાછી ન આવી હોય તો એ જ ટ્રાન્ઝેક્શનની મદદથી ફરિયાદ નોંધાવો અથવા બેંકના અધિકૃત સપોર્ટનો સંપર્ક કરો. સ્થિતિ સ્પષ્ટ થાય ત્યાં સુધી ફરી ચુકવણી કરવાનું ટાળો.',
      hi: 'UPI ऐप में लेन-देन खोलकर स्थिति देखें और उसका रेफ़रेंस नंबर रखें। रकम वापस न आए तो उसी लेन-देन के लिए ऐप में शिकायत दर्ज करें या बैंक की आधिकारिक सहायता से संपर्क करें। स्थिति साफ़ होने तक दोबारा भुगतान से बचें।',
    },
    sources: [npci],
  },
  {
    matches: q => upi.test(q) && /\bpin\b|પિન|पिन|\bqr\b|ક્યૂઆર|क्यूआर/u.test(q),
    text: {
      gu: 'સામાન્ય રીતે UPI પિનનો ઉપયોગ ચુકવણી મંજૂર કરવા માટે થાય છે. પૈસા મેળવવાનું કહીને કોઈ પિન માગે અથવા અજાણ્યો QR સ્કૅન કરાવે તો થોભો. તમારો UPI પિન કોઈને આપશો નહીં.',
      hi: 'आम तौर पर UPI PIN का इस्तेमाल भुगतान मंज़ूर करने के लिए होता है। पैसे पाने के नाम पर कोई PIN माँगे या अनजान QR स्कैन करवाए तो रुकें। अपना UPI PIN किसी से साझा न करें।',
    },
    sources: [npciSafety, npci],
  },
  {
    matches: q => kisan.test(q) && status.test(q),
    demo: { topic: { gu: 'ખેડૂત સહાય', hi: 'किसान सहायता' }, question: { gu: 'PM-Kisan હપ્તાની સ્થિતિ કેવી રીતે તપાસું?', hi: 'पीएम किसान की किस्त का स्टेटस कैसे देखें?' } },
    text: {
      gu: 'PM-Kisanના સત્તાવાર પોર્ટલમાં Know Your Status ખોલો. નોંધણી નંબર દાખલ કરો અને પોર્ટલમાં નોંધાયેલા ફોન પર મળેલો OTP ત્યાં જ વાપરો. ચુકવણીની સ્થિતિ ત્યાં દેખાશે. નંબર યાદ ન હોય તો પોર્ટલમાં Know Your Registration No. પસંદ કરો.',
      hi: 'PM-Kisan के आधिकारिक पोर्टल पर Know Your Status खोलें। पंजीकरण संख्या भरें और रजिस्टर्ड फ़ोन पर आया OTP वहीं इस्तेमाल करें। भुगतान की स्थिति वहाँ दिखेगी। नंबर भूल गए हों तो पोर्टल पर Know Your Registration No. चुनें।',
    },
    sources: [pmKisan],
  },
  {
    matches: q => government.test(q) && /find|discover|search|શોધ|કઈ યોજનાઓ|ढूंढ|ढूँढ|खोज|कौन सी योजनाएं|कौन सी योजनाएँ/u.test(q),
    demo: { topic: { gu: 'સરકારી યોજનાઓ', hi: 'सरकारी योजनाएँ' }, question: { gu: 'મારા માટે સરકારી યોજનાઓ ક્યાં શોધું?', hi: 'अपने लिए सरकारी योजनाएँ कहाँ खोजूँ?' } },
    text: {
      gu: 'સરકારના myScheme પોર્ટલ પર તમારા રાજ્ય અને જરૂરિયાત પ્રમાણે યોજનાઓ શોધો. યોજના ખોલીને પાત્રતા, જરૂરી દસ્તાવેજો અને અરજીની રીત વાંચો. અરજી માટે ત્યાં આપેલી સંબંધિત વિભાગની લિંક વાપરો.',
      hi: 'सरकार के myScheme पोर्टल पर अपने राज्य और ज़रूरत के मुताबिक योजनाएँ खोजें। योजना का पेज खोलकर पात्रता, दस्तावेज़ और आवेदन का तरीका देखें। आवेदन के लिए उसी पेज पर दी गई संबंधित विभाग की लिंक इस्तेमाल करें।',
    },
    sources: [myScheme],
  },
]

export const demoQuestions = guides.flatMap(guide => guide.demo ? [guide.demo] : [])

function normalize(question: string) {
  return question.normalize('NFKC').toLowerCase()
}

export function reviewedAnswer(question: string, language: Language): Answer | undefined {
  const q = normalize(question)
  const guide = guides.find(item => item.matches(q))
  if (guide) return { kind: 'verified', text: guide.text[language], sources: guide.sources }
}

export function guidedReferral(question: string, language: Language): Answer | undefined {
  const q = normalize(question)
  if (aadhaar.test(q)) return {
    kind: 'referral', sources: [uidai, aadhaarDocuments],
    text: language === 'gu' ? 'આધાર વિશેની તમારી ચોક્કસ સ્થિતિ માટે UIDAIની સેવા યાદી જુઓ અથવા અધિકૃત આધાર કેન્દ્રમાં પૂછો. અહીં તમારો આધાર નંબર કે OTP મોકલશો નહીં.'
      : 'आधार से जुड़ी अपनी स्थिति के लिए UIDAI की सेवा सूची देखें या अधिकृत आधार केंद्र से पूछें। अपना आधार नंबर या OTP यहाँ न भेजें।',
  }
  if (bank.test(q) || upi.test(q) || kyc.test(q)) return {
    kind: 'referral', sources: upi.test(q) ? [npci] : [],
    text: language === 'gu' ? 'તમારા ખાતા, ફી અથવા ટ્રાન્ઝેક્શનનો ચોક્કસ જવાબ બેંક પાસે છે. બેંકની અધિકૃત એપમાં મદદ વિભાગ ખોલો અથવા શાખાનો સંપર્ક કરો. ખાતા નંબર કે OTP અહીં શેર કરશો નહીં.'
      : 'अपने खाते, शुल्क या लेन-देन का सही जवाब बैंक से मिलेगा। बैंक की आधिकारिक ऐप में सहायता खोलें या शाखा से संपर्क करें। खाता नंबर या OTP यहाँ साझा न करें।',
  }
  if (kisan.test(q) || government.test(q)) return {
    kind: 'referral', sources: kisan.test(q) ? [pmKisan] : [myScheme],
    text: language === 'gu' ? 'યોજનાની હાલની શરતો માટે સત્તાવાર પોર્ટલ પર યોજનાનું નામ શોધો. ત્યાં પાત્રતા અને અરજીની રીત ચકાસો, અથવા સંબંધિત વિભાગમાં પૂછો.'
      : 'योजना की मौजूदा शर्तों के लिए उसका नाम आधिकारिक पोर्टल पर खोजें। वहाँ पात्रता और आवेदन का तरीका देखें या संबंधित विभाग से पूछें।',
  }
}
