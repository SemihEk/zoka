// The words. Scams are persuasion before they are technology: hurry, fear,
// reward, authority, secrecy. Patterns are written for folded text (lowercase,
// no Turkish dots, see text.js), in Turkish and English side by side.

import { foldMap, findSpans, mixedAlphabetWords, hiddenCharCount, hasBidiOverride, styledCount, clip } from './text.js';

const SIMPLE = {
  urgency: [
    /\b(?:within|in|next)\s+(?:the\s+next\s+)?(?:\d{1,2}|twenty[- ]four|forty[- ]eight)\s*(?:hours?|hrs?|minutes?|mins?)\b/g,
    /\b(?:immediate(?:ly)?\s+(?:action|attention|response)|act\s+(?:now|immediately|fast)|urgent(?:ly)?|expires?\s+(?:today|tonight|soon|in\s+\d+)|expiring\s+(?:today|soon)|(?:final|last)\s+(?:notice|warning|reminder|chance|attempt)|do\s+not\s+ignore|failure\s+to\s+(?:respond|act|comply|verify|pay))\b/g,
    /\b(?:\d{1,3}|yirmi\s?dort|kirk\s?sekiz)\s*(?:saat|dakika|dk)\w*\s+(?:icinde|icerisinde|kaldi|sureniz)\b/g,
    /\b(?:sofortige?\s+(?:massnahme|aktion)|letzte\s+(?:erinnerung|mahnung|warnung)|dernier\s+(?:rappel|avis)|action\s+(?:requise|immediate)|ultimo\s+aviso|accion\s+(?:requerida|inmediata)|acao\s+(?:necessaria|imediata)|laatste\s+(?:herinnering|waarschuwing)|ultimo\s+avviso|dans\s+les\s+\d+\s+heures|innerhalb\s+von\s+\d+\s+stunden|en\s+las\s+proximas\s+\d+\s+horas|em\s+ate\s+\d+\s+horas|binnen\s+\d+\s+uur)\b/g,
    /\bacil(?:en)?\b(?!\s+(?:servis|durum|saglik|cagri|tip))|\b(?:derhal|ivedi(?:likle)?|vakit\s+kaybetmeden|gecikmeden|hemen\s+(?:tikla|giris|ode|guncelle|onayla|dogrula|aray|islem)\w*|son\s+(?:uyari|ihtar|ihbar|gun|sans|hatirlatma|firsat)\w*|bugun\s+son|sure(?:niz|si|n)?\s+(?:doluyor|dolmak|dolmadan|bugun\s+doluyor|sona\s+er)\w*|aksi\s+(?:halde|takdirde))\b/g,
  ],
  'account-threat': [
    /\byour\s+(?:[\w-]+\s+){0,3}(?:account|access|profile|card|mailbox|service|subscription|membership|page|line|wallet|domain|storage|files|photos|e-?mail|id)s?\b[^\n.]{0,60}\b(?:suspend|lock(?:ed|out)|limited|limitation|restrict|disabl|terminat|deactivat|clos(?:ed|ure)|delet|block|on\s+hold|revok|frozen|expired)\w*/g,
    /\b(?:account|mailbox|profile|wallet|membership|access|subscription)\s+(?:has\s+been|have\s+been|will\s+be|is\s+being|was|is)\s+(?:\w+\s+)?(?:suspend|locked|limited|restrict|disabl|terminat|deactivat|closed|delet|block|revok|frozen|expired|on\s+hold)\w*/g,
    /\b(?:suspend|lock|restrict|disabl|terminat|deactivat|block|clos|delet)\w*\s+(?:of\s+)?your\s+(?:[\w-]+\s+){0,2}(?:account|access|card|mailbox|profile|service)\b/g,
    /\b(?:avoid|prevent)\s+(?:\w+\s+){0,3}(?:suspension|closure|termination|deactivation|interruption)\b|\bloss\s+of\s+access\b/g,
    /\b(?:hesab\w*|hesap(?:lar)?\w*|kart(?:iniz|ini|in|larini)\w*|hatt?iniz\w*|abonelig\w*|uyelig\w*|profil\w*|erisim\w*|sayfaniz\w*|internetiniz\w*|cihaziniz\w*|e-?posta\w*|cuzdan\w*)\s[^\n.]{0,60}\b(?:askiya|kapatil|kapanacak|bloke|engellen|durdurul|iptal\s+(?:edil|olac)|dondurul|sonlandiril|kisitlan|silinecek|devre\s+disi|pasif)\w*/g,
  ],
  'legal-threat': [
    /\b(?:legal\s+(?:action|proceedings|consequences)|warrant\s+for\s+your\s+arrest|arrest\s+warrant|prosecut(?:ed|ion)|criminal\s+charges?|court\s+(?:order|summons)|debt\s+collect\w+)\b/g,
    /\b(?:icra(?!at)\w*|haciz\w*|yasal\s+(?:islem|takip|yol)\w*|suc\s+duyurusu|hukuki\s+(?:islem|surec)\w*|dava\s+ac\w*|tutuklan\w*|gozalt\w*|yakalama\s+karari)\b/g,
  ],
  'debt-lure': [
    /\b(?:hgs|ogs|trafik|kopru|otoyol|kacak|gecis|vergi|prim|gss|kyk)\w*\s+(?:\w+\s+){0,3}(?:borc|ceza|ihlal|gecikme)\w*/g,
    /\b(?:borc|ceza)\w*\s+(?:\w+\s+){0,3}(?:bulunmakta|bulunuyor|odeyin|odeme|sorgula|gorunmekte)\w*/g,
    /\b(?:unpaid|outstanding|overdue)\s+(?:toll|fine|balance|tax\w*|bill|payment)s?\b|\btoll\s+(?:violation|fee|balance|charge)s?\b/g,
  ],
  reward: [
    /\b(?:congratulations\b(?=[^\n]{0,120}\b(?:won|winner|selected|chosen|prize|reward|gift|claim|lucky))|you(?:'ve|\s+have)?\s+won\b|you(?:'ve|\s+have|\s+were|'re|\s+are)\s+(?:been\s+)?(?:selected\s+(?:for|to|as)|chosen\s+(?:for|to|as)|(?:a|the|our)\s+(?:lucky\s+)?winner)|lucky\s+winner|claim\s+(?:your|the)\s+(?:\w+\s+)?(?:prize|reward|gift|bonus|refund|airdrop|cash)|(?:refund|payout|reward)\s+(?:is\s+)?(?:ready|pending|waiting|approved)|free\s+(?:iphone|gift|spins?|crypto|money))\b/g,
    /\b(?:(?:sie|du|je|u)\s+(?:haben|hast|hebt|heeft)\b[^\n.!?]{0,60}\b(?:gewonnen|gewinnen)|vous\s+(?:avez\s+ete|etes)\s+(?:selectionne|gagnant)|vous\s+avez\s+gagne|sie\s+wurden\b[^\n.!?]{0,60}\bausgewahlt|herzlichen\s+gluckwunsch|ha\s+sido\s+seleccionad|has\s+ganado|voce\s+(?:foi\s+selecionad|ganhou)|gefeliciteerd|je\s+bent\s+geselecteerd|congratulazioni|hai\s+vinto)\w*/g,
    /\b(?:tebrikler(?=[^\n]{0,120}\b(?:kazan|hediye|odul|cekilis|hak|talihli)\w*)|(?<!indirim\s)(?:kazandiniz|kazandin)|talihli\w*|hediye\w*\s+(?:\w+\s+){0,2}(?:hazir|kazan|teslim|talep|sizi\s+bekliyor)\w*|odul\w*\s+(?:\w+\s+){0,2}(?:kazan|talep|teslim|hazir)\w*|\d+\s*gb\s+(?:hediye|bedava|ucretsiz)\w*|(?:puan|bonus|ikramiye|iade|destek\s+odeme)\w*\s+(?:\w+\s+){0,3}(?:hak\s+kazan|yatirildi|yatirilacak|hazir|suresi|sona\s+er|silin|talep|almak)\w*)\b/g,
  ],
  'credential-request': [
    /\b(?:verify|confirm|validate|update|restore|re-?activate|authenticate|unlock|review)\s+(?:your|the|this)\s+(?:\w+\s+){0,3}(?:account|identity|password|credentials?|login|billing|payment|card|bank|details|information|mailbox|e-?mail|wallet|profile|access|address)\b/g,
    /\b(?:sign|log)[\s-]?(?:in|on)\s+(?:here|below|now|to\s+(?:verify|confirm|avoid|keep|restore|review|continue|unlock|secure))\b/g,
    /\bkeep\s+(?:my|your|the|current|same)\s+(?:\w+\s+)?password\b/g,
    /\b(?:hesab|hesap|kimlig|bilgi|sifre|parola|kart|adres|odeme|e-?posta|profil|iletisim)\w*\s+(?:\w+\s+){0,3}(?:dogrula|guncelle|onayla|teyit\s+et|yenile|koru(?:yun|mak\s+icin))\w*/g,
    /\b(?:dogrulama|guncelleme|onay|teyit)\s+(?:islemi|yapmaniz|yapmazsaniz|icin\s+(?:tikla|giris|link|baglanti))\w*/g,
  ],
  'password-expiry': [
    /\bpassword\b[^\n.]{0,40}\bexpir\w*|\bexpir\w*\b[^\n.]{0,30}\bpassword\b/g,
    /\b(?:sifre|parola)\w*\b[^\n.]{0,50}\b(?:sure\w*\s+(?:\w+\s+)?(?:dol|bit)|gecerlilig|sona\s+er)\w*/g,
  ],
  'delivery-lure': [
    /\b(?:package|parcel|shipment|delivery)\b[^\n.]{0,80}\b(?:could\s+not|couldn'?t|unable|failed|on\s+hold|held\s+at|incomplete|missed|undeliverable|invalid\s+address|customs)\b/g,
    /\b(?:redelivery|re-delivery|customs)\s+(?:fee|charge)\b/g,
    /\b(?:kargo|gonderi|paket|teslimat)\w*\b[^\n]{0,90}\b(?:teslim\s+edileme|adres\w*\s+(?:\w+\s+)?(?:eksik|hatali|yetersiz|yanlis)|bekletil|bekliyor|beklemekte|iade\s+edil|gumruk|dagitim\s+merkez|depoda)\w*/g,
    /\badres\w*\s+(?:\w+\s+)?(?:eksik|hatali|yetersiz|yanlis)\w*/g,
  ],
  'signin-alert': [
    /\b(?:unusual|suspicious|unrecogni[sz]ed|unauthori[sz]ed|unknown)\s+(?:sign[-. ]?in|log[- ]?in|login|activity|access|device|attempt)\w*|\bnew\s+(?:sign-?in|login)\s+(?:from|on|to|attempt|detected)|\b(?:someone|a\s+user)\s+(?:just\s+|has\s+)?(?:tried\s+to\s+[li]og|[li]ogged|signed)\b/g,
    /\b(?:supheli|olagan\s*disi|izinsiz|yetkisiz|bilinmeyen)\s+(?:\w+\s+)?(?:giris|oturum|islem|erisim|cihaz|etkinlik)\w*|\b(?:yeni|farkli|baska)\s+bir\s+(?:cihaz|konum|sehir|yer)\w*\s+(?:\w+\s+){0,3}(?:giris|oturum)\w*|\bhesabiniza\s+(?:\w+\s+){0,3}giris\s+yapil\w*/g,
  ],
  'advance-fee': [
    /\b(?:next\s+of\s+kin|inheritance\s+(?:fund|claim|payment)|unclaimed\s+(?:fund|inheritance|deposit)s?|compensation\s+(?:fund|payment)|atm\s+(?:master\s*)?card\s+(?:worth|valued?|payment)|(?:dear|valued)\s+(?:\w+\s+)?beneficiary|dear\s+beloved|beloved\s+in\s+(?:christ|the\s+lord)|you\s+(?:currently\s+)?own\s+\d[\d.,]*\s+[\w ]{0,20}shares?|sum\s+of\s+(?:us\s?)?[$€£]?\s?\d[\d.,]*\s*(?:million|m\b|usd|dollars)|[$€£]\s?\d[\d.,]*\s*(?:million|m)\b(?=[^\n]{0,160}\b(?:transfer|donat|fund|beneficiary|bank)\w*)|donat(?:e|ion|ing)\s+(?:of\s+|the\s+sum\s+)[^\n]{0,30}(?:million|\d{3},\d{3}))\b/g,
    /\b(?:miras\w*\s+(?:\w+\s+){0,4}(?:hak|kaldi|transfer|avukat|fon)\w*|varis\w*\s+(?:olarak|bulun)\w*|milyon\s+(?:dolar|euro|usd)\w*\s+(?:\w+\s+){0,5}(?:bagis|transfer|miras|fon|hesab)\w*|sahipsiz\s+(?:fon|hesap|para)\w*)/g,
  ],
  'mailbox-lure': [
    /\b(?:you\s+have\s+(?:a|\d+)\s+new\s+(?:voice\s?(?:mail|message)|fax|secure\s+(?:message|document))|new\s+voicemail|shared\s+(?:a\s+)?(?:file|document|folder)\s+with\s+you|(?:mailbox|storage|cloud)\s+(?:is\s+)?(?:almost\s+|nearly\s+)?full|(?:quota|storage\s+limit)\s+(?:has\s+been\s+)?(?:exceeded|reached|limit)|\d+\s+(?:pending|undelivered|quarantined)\s+(?:e-?mails?|messages?))\b/g,
    /\b(?:posta\s+kutu\w*\s+(?:\w+\s+)?(?:dolu|doldu|dolmak)|kota\w*\s+(?:dolu|asil)|(?:bekleyen|iletilemeyen|karantina\w*)\s+(?:\w+\s+)?(?:mesaj|e-?posta)|sesli\s+mesaj\w*|size\s+(?:bir\s+)?(?:belge|dosya|evrak)\s+(?:paylas|gonder))\w*/g,
  ],
  'platform-switch': [
    /\b(?:whatsapp|telegram)\w*(?:'?(?:tan|ten|dan|den|a|e|uzerinden|hattindan))?\s+(?:\w+\s+){0,2}(?:ulas|yaz|iletis|mesaj|ekle|katil)\w*/g,
    /\b(?:contact|message|text|add|join|reach)\s+(?:me|us|our\s+\w+|him|her)?\s*(?:on|via|in|through)\s+(?:whatsapp|telegram)\b/g,
  ],
  investment: [
    /\b(?:guaranteed|risk[- ]free)\s+(?:returns?|profits?|income)\b|\bdouble\s+your\s+(?:money|bitcoin|crypto|investment)\b/g,
    /\bgarantili\s+(?:kazanc|getiri|kar|gelir)\w*|%\s?\d{2,3}\s*(?:kar|kazanc|getiri)\b|\bparani\w*\s+(?:ikiye|uce)\s+katla\w*/g,
  ],
  'qr-in-mail': [
    /\b(?:scan|tara|okut)\w*\s+(?:\w+\s+){0,3}(?:qr|kare\s?kod|karekod)\w*|\bqr\s?(?:code|kod)\w*\s+(?:\w+\s+){0,3}(?:scan|tara|okut)\w*/g,
  ],
  'generic-greeting': [
    /(?:^|\n)\s*(?:dear\s+(?:customer|user|client|member|sir|madam|valued\s+\w+|account\s+holder|e-?mail\s+user)|sayin\s+(?:musteri|kullanici|abone|yetkili|ilgili|uye)\w*|degerli\s+(?:musteri|kullanici|uye|abone)\w*)/g,
  ],
};

const NEGATED = /\b(?:never|do\s+not|don'?t|not\s+share|won'?t|will\s+not|kimse\w*|asla|hicbir)\b|\b(?:paylas|soyle|ilet|ver|gonder|yolla)m(?:a|e)(?:yin|yiniz|\b)/;

const OTP = [
  /\b(?:send|forward|share|tell|give|text|read|reply\s+with|provide)\b[^\n.?!]{0,40}\b(?:(?:verification|security|confirmation|log-?in|sign-?in|access|activation|one[- ]time|sms|whatsapp|auth\w*|google|\d[- ]?digit)\s+(?:pass)?(?:code|pin|password)|otp|passcode)\b/g,
  /\b(?:send|forward|share|tell|give|text|read)\s+(?:me|us)\s+(?:back\s+)?(?:the|that|this|your)\s+(?:\w+\s+)?(?:code|pin)\b/g,
  /\b(?:(?:dogrulama|onay|guvenlik|aktivasyon|sms|tek\s+kullanimlik|gelen|haneli|gonderdigim|whatsapp)\s+(?:\w+\s+){0,2}(?:kod|sifre)|kod(?!lama))\w*\b[^\n.]{0,60}\b(?:ilet(?:ir\s?misin|in|iniz|ebilir)|gonder(?:ir\s?misin|in|iniz|ebilir)|yolla(?:r\s?misin|yin)|soyle(?:r\s?misin|yin|yiniz)|paylas(?:ir\s?misin|in|iniz)|atar\s?misin)\w*/g,
];
const OTP_MISTAKE = [
  /\byanlislikla\b[^\n]{0,100}\bkod\w*/g, /\bkod\w*\b[^\n]{0,100}\byanlislikla\b/g,
  /\b(?:accidentally|by\s+(?:mistake|accident))\b[^\n]{0,80}\bcode\b/g, /\bcode\b[^\n]{0,80}\b(?:accidentally|by\s+(?:mistake|accident))\b/g,
];

const CARD = /\b(?:card\s+number|cvv2?|cvc2?|expir(?:y|ation)\s+date|social\s+security\s+number|ssn|kart\s+(?:numara|bilgi|sifre)\w*|son\s+kullanma\s+tarih\w*|anne\s+kizlik\w*|t\.?\s?c\.?\s+kimlik\s+(?:no|numara)\w*|(?:internet\s+bankaciligi|e-?devlet)\s+sifre\w*)/g;
const ASK = /\b(?:enter|provide|submit|send|reply|confirm|fill|type|gir|yaz|gonder|ilet|paylas|onayla|doldur|dogrula|guncelle)\w*/;

const WIN_R = /\b(?:win(?:dows)?\s*(?:key|tusu\w*|logo)?\s*(?:\+|ve|and|plus)\s*['"]?r\b|press\s+(?:the\s+)?win(?:dows)?\b)/g;
const PASTE = /\bctrl\s*\+\s*v\b|\bcmd\s*\+\s*v\b|\bpaste\b|\byapistir\w*/g;
const RUNNER = /\b(?:run\s+(?:dialog|box|window)|calistir\s+(?:penceresi|kutusu|ekrani)\w*|powershell|terminal\w*|command\s+prompt|komut\s+(?:istemi|satiri)\w*|file\s+explorer|dosya\s+gezgini\w*|address\s+bar|adres\s+cubugu\w*)\b/g;
const PRETEXT = /\b(?:captcha|robot|human|verif\w*|dogrula\w*|insan|fix|hata|error|update|guncelle\w*|cloudflare|onar\w*)\b/;
const COMMAND = /\b(?:powershell(?:\.exe)?\s+[-/]\w+|mshta(?:\.exe)?\s+["']?(?:https?|vbscript|javascript)|iex\s*\(|\|\s*iex\b|invoke-(?:expression|webrequest|restmethod)|iwr\s+["']?https?|certutil(?:\.exe)?\s+-urlcache|bitsadmin\s+\/transfer|msiexec\s+\/\w+\s+["']?https?|curl\s+[^\n|]{0,200}\|\s*(?:ba|z)?sh\b|osascript\s+-e|frombase64string)[^\n]{0,160}/g;

const DEVICE = /\b(?:microsoft\.com\/devicelogin|aka\.ms\/devicelogin|login\.microsoft\.com\/device|google\.com\/device|github\.com\/login\/device)\b/g;
const SEED = /\b(?:seed|(?:secret\s+)?recovery|mnemonic)\s+(?:phrase|words?)\b|\bsecret\s+phrase\b|\b(?:12|24)[- ]?(?:word|kelime)\w*|\bwallet\W+(?:\w+\W+){0,4}private\s+keys?\b|\bprivate\s+keys?\W+(?:\w+\W+){0,4}wallet\b|\bgizli\s+(?:kelime|anahtar|kurtarma)\w*|\bkurtarma\s+(?:kelime|ifade|cumle)\w*/g;
const WALLET = /\bconnect\s+(?:your\s+)?wallet\b|\bcuzdan\w*\s+(?:\w+\s+)?(?:bagla|dogrula)\w*|\bwallet\s+(?:verification|validation|sync\w*)\b|\bwallet\s+(?:has|is|was)\s+(?:not\s+(?:yet\s+)?(?:been\s+)?)(?:verified|validated)\b|\b(?:kyc|wallet)\s+verification\b|\bairdrop\b|\btoken\s+(?:redistribution|allocation|distribution|claim)\b|\b(?:xrp|eth|sol|btc|usdt|bnb|crypto)\s+(?:\w+\s+)?(?:bonus|rewards?|giveaway|allocation|distribution)\b|\bclaim\s+(?:your\s+)?(?:tokens?|coins?|nft)\b/g;

const REMOTE = /\b(?:any\s?desk|team\s?viewer|quick\s?assist|quick\s?support|rust\s?desk|screen\s?connect|connectwise|ultra\s?viewer|supremo|alpemix|hopto\s?desk)\b/g;
const DO_INSTALL = /\b(?:download|install|open|run|connect|give\s+(?:us\s+)?access|indir|kur|yukle|ac(?:in|iniz)?|baglan)\w*\b/;
const APP = /\b(?:uygulama|app|apk)\w*\s+(?:\w+\s+){0,2}(?:indir|yukle|kur|guncelle)\w*|\b(?:indir|yukle|kur|install|download)\w*\s+(?:\w+\s+){0,3}(?:uygulama\w*|app|apk)\b/g;

const POLICE = /\b(?:savci\w*|polis\w*|komiser\w*|emniyet\w*|jandarma\w*|masak|terorle\s+mucadele|siber\s+suc\w*|interpol|prosecutor|police|detective|federal\s+agent)\b/g;
const SAFE = /\bguvenli\s+hesa[bp]\w*|\bsafe\s+account\b/g;
const POLICE_ASK = /\b(?:para\w*\s+(?:\w+\s+){0,2}(?:transfer|aktar|cek|yatir|teslim)\w*|altin\w*|adiniz\w*\s+(?:\w+\s+){0,4}(?:karis|suc|dosya)\w*|kimseye\s+(?:soyleme|anlatma|bilgi\s+verme|bahsetme)\w*|gizli\s+(?:yurut|operasyon|sorusturma)\w*|transfer\s+(?:your\s+)?money|do\s+not\s+tell\s+anyone)\b/g;

const GIFT = /\bgift\s?cards?\b|\b(?:google\s+play|itunes|steam|apple|razer|playstation)\s+(?:gift\s+)?(?:cards?|kart\w*|kod\w*)\b|\bhediye\s+kart\w*/g;
const GIFT_ASK = /\b(?:buy|purchase|get|pick\s+up|scratch|al(?:ir\s?misin|abilir\s?misin|man|in|iniz)?|satin\s+al\w*|kazi\w*|fotograf\w*|photo|picture|kod\w*\s+(?:gonder|ilet|at)\w*|send\s+(?:me\s+)?the\s+codes?)\b/;
const HUSH = /\b(?:keep\s+(?:this|it)\s+(?:confidential|between\s+us|quiet|a\s+surprise)|confidential(?:ly)?|discreet(?:ly)?|don'?t\s+tell|surprise|gizli\s+(?:tut|kal)\w*|aramizda\s+kal\w*|kimseye\s+(?:soyleme|bahsetme|anlatma)\w*|surpriz\w*)\b/g;
const BUSY = /\b(?:are\s+you\s+(?:available|free|at\s+your\s+desk|in\s+the\s+office)|i'?m\s+in\s+(?:a|the)\s+(?:\w+\s+)?meeting|in\s+meetings?\s+all\s+day|can'?t\s+(?:talk|take\s+calls?)|musait\s+misin\w*|toplantida\w*|telefonla?\s+(?:konusam|goruseme|cikam)\w*|telefona\s+(?:cikam|bakam)\w*)\b/g;
const PAY = /\b(?:wire\s+transfer|bank\s+transfer|process\s+(?:a|this|the)\s+payment|urgent\s+payment|make\s+a\s+payment|(?:acil|hizli)\s+(?:odeme|havale|eft|transfer)\w*|(?:havale|eft|fast|odeme)\s+(?:yap|gonder|cikar)\w*|iban\w*\s+(?:gonder|yatir|havale|at)\w*)\b/g;
const BANK_CHANGE = /\b(?:iban|hesap\s+(?:numara|bilgi)|banka\s+(?:hesa[bp]|bilgi))\w*\b[^\n]{0,60}\b(?:degis|guncellen|yenilen)\w*|\b(?:yeni|guncel)\s+(?:iban|banka\s+hesa[bp]|hesap\s+(?:numara|bilgi))\w*|\b(?:new|updated|changed?)\s+(?:our\s+)?(?:bank(?:ing)?|account|payment)\s+(?:details|information|number|instructions)\b|\bbank(?:ing)?\s+(?:details|account|information)\s+(?:have|has|had)?\s*(?:been\s+)?(?:changed|updated)\b/g;
const PAYMENT_CTX = /\b(?:odeme\w*|fatura\w*|havale\w*|transfer\w*|invoice\w*|payment\w*|remit\w*|pay)\b/;

const EARN = /\b(?:earn|make)\s+(?:up\s+to\s+)?[$€£]?\s?\d[\d.,]*\s*(?:\$|€|£|usd|eur|dollars?)?\s*(?:\/|per|a|each|every)?\s*(?:day|daily|week|weekly|hour)\b|\bgunluk\s+(?:\w+\s+)?\d[\d.,]*\s*(?:tl|₺|lira|dolar|usd)?|\b\d[\d.,]*\s*(?:tl|₺|lira)\w*\s+(?:gunluk|kazan)\w*/g;
const JOB = /\b(?:work\s+from\s+home|part[- ]?time\s+(?:job|work)|remote\s+job|simple\s+tasks?|like\s+(?:youtube\s+)?videos?|no\s+experience|evden\s+calis\w*|ek\s+(?:is|gelir)\b|basit\s+gorev\w*|video\w*\s+begen\w*|deneyim\s+(?:gerek|sart)\w*|(?:is|part)\s+ilani|hr\s+(?:manager|department|team)|insan\s+kaynaklari)\b/g;

const SEX = /\b(?:webcam|recorded\s+you|video\s+of\s+you|adult\s+(?:sites?|websites?|content|videos?)|porn\w*|masturbat\w*|kameran\w*|mahrem\w*|ozel\s+(?:goruntu|video)\w*|cinsel\s+icerik\w*)\b/g;
const SEX_THREAT = /\b(?:send\s+(?:this|the|your)\s+(?:video|footage|recording)|(?:to\s+)?all\s+(?:of\s+)?your\s+(?:contacts|friends|family)|i\s*(?:'ve|\s+have)?\s*(?:hacked|recorded|infected|installed|gained)|masturbat\w*|rehber\w*|tanidik\w*|yayinla\w*|ifsa\w*|kayit\s+altina|gondere(?:cegim|cem))\b/;
const SEX_PAY = /\b(?:bitcoin|btc|usdt|crypto|wallet|kripto\w*|cuzdan\w*)\b/g;

const INVOICE = /\b(?:invoice|membership|subscription|auto-?\s?renew\w*|renew(?:al|ed)|charged|order\s+(?:confirm\w*|id|no|number|#)|receipt|purchase\s+of|fatura\w*|abonelig\w*)\b/g;
const CALL = /\b(?:call|contact|reach|dial|phone|help\s?line|toll[- ]free|(?:cancel|refund|dispute)\w*|aray\w*|arayip|iptal\s+(?:icin|etmek)\w*)\b/;
const NOT_YOU = /\b(?:size\s+ait\s+degil\w*|bilginiz\s+disinda|siz\s+yapmadiysaniz|if\s+(?:this\s+)?(?:was\s+not|wasn'?t|not)\s+(?:you|authoriz\w*|made\s+by\s+you)|did\s+not\s+(?:authorize|make|place)|didn'?t\s+(?:authorize|make|place))\b/g;

// Money that has supposedly already moved, or an invitation to stop it
const CHARGED = /\b(?:(?:auto\w*|successfully|been|be|is|was)[\s-]+(?:renew\w*|charged|debited|billed|processed|deducted)|auto[\s-]?(?:debit|pay|charge|renew\w*)|(?:cancel|refund|dispute|unauthori[sz]ed)\w*|iptal\w*|iade\w*|tahsil\w*|cekilecek\w*|yenilen\w*)\b/;
const WON = /\b(?:you\s+have\s+won|you'?ve\s+won|has\s+been\s+awarded|claim\s+your\s+(?:prize|reward)|kazandiniz|talihli\w*)\b/g;

const ARCHIVE_PW = /\b(?:password|passcode|sifre\w*|parola\w*)\s*(?:is|for\s+the\s+(?:file|archive|zip)\s+is)?\s*[:=]\s*\S{3,16}|\b(?:zip|rar|arsiv|dosya)\w*\s+(?:password|sifre\w*|parola\w*)\b[^\n]{0,30}/g;

export const PHONES = [
  /(?<![\d.])(?:\+?90|0)?[\s.-]?\(?(?:5\d{2}|850|2\d{2}|3\d{2}|4\d{2})\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}(?!\d)/g,
  /(?<!\d)444[\s.-]?\d[\s.-]?\d{3}(?!\d)/g,
  /(?<![\d.])(?:\+?1[\s().–—-]{0,5})?\(?\d{3}[\s().–—-]{1,5}\d{3}[\s().–—-]{1,5}\d{4}(?!\d)/g,
  /\+\d{1,3}[\s.-]?\(?\d{1,4}\)?(?:[\s.-]?\d){6,10}(?!\d)/g,
  /(?<![\d.])0\d{3,4}[\s-]?\d{3}[\s-]?\d{3,4}(?!\d)/g,
];
export function phones(text) {
  const out = [];
  for (const re of PHONES) for (const m of text.matchAll(re)) {
    const s = m.index + (m[0].match(/^[\s.-]*/)[0].length), v = m[0].trim();
    const digits = v.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 14 || /^\d+$/.test(v) && digits.length === 10 && !/^[25348]/.test(digits)) continue;
    if (!out.some((o) => s < o.end && s + v.length > o.start)) out.push({ start: s, end: s + v.length, value: v.replace(/^[.-]+/, '') });
  }
  return out.slice(0, 5);
}

const MONEY = /(?:[$€£₺]\s?(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?))|(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s?(tl|try|₺|usd|dolar|eur|euro|€|\$|£|gbp|lira)(?![a-z])/g;
const FEE = /\b(?:fee|fees|pay|payment|charge|shipping|customs|redelivery|ucret\w*|odeme\w*|odeyin|gumruk\w*|kargo\w*|teslimat\w*|gonderi\w*|islem\w*)\b/;
const toNumber = (s) => {
  const t = s.replace(/\s/g, '');
  const dot = t.lastIndexOf('.'), com = t.lastIndexOf(',');
  const d = Math.max(dot, com);
  if (d >= 0 && t.length - d - 1 <= 2) return +(t.slice(0, d).replace(/[.,]/g, '') + '.' + t.slice(d + 1));
  return +t.replace(/[.,]/g, '');
};

/** Blank out "> quoted" lines of a reply, unless the whole mail is one big quote. */
function blankQuotes(text) {
  const lines = text.split('\n');
  const quoted = lines.filter((l) => /^\s*[>|]/.test(l)).length;
  if (!quoted || quoted > lines.filter((l) => l.trim()).length * 0.7) return text;
  return lines.map((l) => (/^\s*[>|]/.test(l) ? ' '.repeat(l.length) : l)).join('\n');
}

/**
 * Read subject and body together, report where each trick sits.
 * @param parts [{ where: 'subject'|'body', text }]
 */
export function scanText(parts) {
  const full = parts.map((p) => blankQuotes(p.text)).join('\n');
  const fm = foldMap(full);
  const offsets = [];
  let o = 0;
  for (const p of parts) { offsets.push({ ...p, from: o, to: o + p.text.length }); o += p.text.length + 1; }
  const place = (sp) => {
    const p = offsets.find((x) => sp.start >= x.from && sp.start <= x.to) ?? offsets.at(-1);
    return { where: p.where, start: Math.max(0, sp.start - p.from), end: Math.min(p.text.length, sp.end - p.from) };
  };
  const findings = [];
  const add = (id, spans, vars = {}, sev) => findings.push({ id, vars, sev, at: spans.map(place).filter((s) => s.end > s.start) });
  const spans = (re, limit) => findSpans(fm, re, limit);
  const has = (re) => { re.lastIndex = 0; const r = re.test(fm.text); re.lastIndex = 0; return r; };
  const near = (sp, re, d = 90) => re.test(fm.text.slice(Math.max(0, posOf(sp.start) - d), posOf(sp.end) + d));
  const posOf = (orig) => { let lo = 0, hi = fm.at.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (fm.at[mid] < orig) lo = mid + 1; else hi = mid; } return lo; };

  for (const [id, list] of Object.entries(SIMPLE)) {
    const hit = list.flatMap((re) => spans(re, 4)).sort((a, b) => a.start - b.start);
    if (hit.length) add(id, hit.slice(0, 5), { quote: clip(full.slice(hit[0].start, hit[0].end), 60), n: hit.length });
  }

  // "KOD yazip 5555'e gonderin" is an ad, not a thief
  const otp = OTP.flatMap((re) => spans(re)).filter((s) => !/\b\d{4}\s?['’]?\s?(?:e|a|ye|ya)\b/.test(fm.text.slice(posOf(s.start), posOf(s.end) + 10)) && !NEGATED.test(fm.text.slice(Math.max(0, posOf(s.start) - 25), posOf(s.end) + 25)));
  const mistake = OTP_MISTAKE.flatMap((re) => spans(re, 2)).filter((s) => !NEGATED.test(s.text));
  if (otp.length || mistake.length) add('otp-request', [...mistake, ...otp].slice(0, 3), { quote: clip(full.slice((mistake[0] ?? otp[0]).start, (mistake[0] ?? otp[0]).end), 60) });

  const card = spans(CARD).filter((s) => near(s, ASK));
  if (card.length) add('card-request', card.slice(0, 3), { quote: clip(card.map((c) => full.slice(c.start, c.end)).join(', '), 60) });

  const winr = spans(WIN_R, 3), paste = spans(PASTE, 3), runner = spans(RUNNER, 3);
  if (paste.length && (winr.length || (runner.length && PRETEXT.test(fm.text)))) add('clickfix', [...winr, ...runner, ...paste].sort((a, b) => a.start - b.start));
  const cmd = spans(COMMAND, 3);
  if (cmd.length) add('malicious-command', cmd, { cmd: clip(full.slice(cmd[0].start, cmd[0].end), 90) });

  const device = spans(DEVICE, 2);
  if (device.length && /\b(?:code|kod\w*)\b/.test(fm.text)) add('device-code', device, { page: device[0].text });
  const seed = spans(SEED, 3);
  if (seed.length) add('seed-phrase', seed, {}, seed.some((s) => near(s, /\b(?:enter|import|provide|verify|confirm|type|submit|gir|yaz|dogrula|onayla|paylas|gonder)\w*/, 120)) ? 'critical' : 'medium');
  const wallet = spans(WALLET, 3);
  if (wallet.length) add('wallet-connect', wallet);

  const remote = spans(REMOTE, 3).filter((s) => near(s, DO_INSTALL, 60));
  if (remote.length) add('remote-access', remote, { tool: full.slice(remote[0].start, remote[0].end) });

  const safe = spans(SAFE, 2), police = spans(POLICE, 3), ask = spans(POLICE_ASK, 4);
  if (safe.length || (police.length && ask.length)) add('fake-police', [...police, ...safe, ...ask].sort((a, b) => a.start - b.start).slice(0, 5));

  const gift = spans(GIFT, 3), hush = spans(HUSH, 3), busy = spans(BUSY, 3), pay = spans(PAY, 3);
  const giftAsk = gift.filter((s) => near(s, GIFT_ASK, 80));
  if (giftAsk.length && (hush.length || busy.length || /\bkod\w*|\bcodes?\b|\bscratch|\bkazi/.test(fm.text))) add('gift-cards', giftAsk);
  if (hush.length && (pay.length || giftAsk.length || busy.length) || (busy.length && pay.length)) add('bec-request', [...busy, ...hush, ...pay].sort((a, b) => a.start - b.start).slice(0, 5));
  const change = spans(BANK_CHANGE, 3);
  if (change.length && PAYMENT_CTX.test(fm.text)) add('bank-change', change, { quote: clip(full.slice(change[0].start, change[0].end), 60) });

  const job = spans(JOB, 5), earn = spans(EARN, 3);
  if (job.length && (earn.length || job.length >= 2)) add('job-scam', [...job, ...earn].sort((a, b) => a.start - b.start).slice(0, 5));

  const sex = spans(SEX, 3), sexPay = spans(SEX_PAY, 2);
  if (sex.length && sexPay.length && SEX_THREAT.test(fm.text)) add('sextortion', [...sex, ...sexPay]);

  const money = spans(MONEY, 12).map((s) => ({ ...s, value: toNumber(s.m[1] ?? s.m[2] ?? '0') }));
  const tel = phones(full);
  const invoice = spans(INVOICE, 3);
  const brief = full.length < 4000;
  const dial = tel.some((t) => near(t, CALL, 90));
  if (brief && dial && invoice.length > 1 && money.length && CHARGED.test(fm.text)) add('callback', [...invoice, ...tel].slice(0, 5), { phone: tel[0].value });
  else if (brief && dial && has(WON)) add('callback', [...spans(WON, 2), ...tel].slice(0, 5), { phone: tel[0].value });
  else if (brief && dial && has(NOT_YOU)) add('call-number', [...spans(NOT_YOU, 2), ...tel], { phone: tel[0].value });
  const small = money.filter((s) => s.value > 0 && s.value <= (/tl|try|₺|lira/.test(s.text) ? 150 : 10) && near(s, FEE, 70));
  if (small.length) add('small-fee', small.slice(0, 2), { amount: clip(full.slice(small[0].start, small[0].end), 20) });

  const app = spans(APP, 3);
  const pw = spans(ARCHIVE_PW, 2);

  const styled = styledCount(full);
  if (styled >= 8) add('fancy-text', [], { n: styled });
  const dotted = [...full.matchAll(/(?<![\p{L}\d.@/])\p{L}\.\p{Ll}{2,}(?![\p{L}.])/gu)];
  if (dotted.length >= 3) add('dotted-words', dotted.slice(0, 4).map((m) => ({ start: m.index, end: m.index + m[0].length })), { word: dotted[0][0], clean: dotted[0][0].replace('.', '') });
  const invisible = hiddenCharCount(full);
  if (invisible >= 3) add('invisible-chars', [], { n: invisible });
  if (hasBidiOverride(full)) add('bidi-text', []);
  const mixed = mixedAlphabetWords(full);
  if (mixed.length) add('mixed-alphabet', mixed, { word: mixed[0].word, latin: mixed[0].looksLike, ch: mixed[0].foreign[0].ch, script: mixed[0].foreign[0].script });

  return { findings, phones: tel, app: app.map(place), archivePw: pw.map(place), fm, place, full };
}
