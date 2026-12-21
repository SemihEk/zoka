// Text normalisation shared by every detector.
//
// Scam texts are written to dodge filters: Turkish letters typed without dots,
// Cyrillic look-alikes, zero-width characters in the middle of words. Matching
// happens on a folded copy, and `at` maps every folded character back to its
// place in the original so the UI can underline the exact spot.

const FOLD = new Map();
const HOMO = new Map();
const put = (map, to, chars) => { for (const c of chars) map.set(c, to); };

put(FOLD, 'i', 'İIıÎîÍíÌìÏï');
put(FOLD, 'c', 'Çç');
put(FOLD, 'g', 'Ğğ');
put(FOLD, 'o', 'ÖöÓóÒòÔôÕõ');
put(FOLD, 's', 'Şşß');
put(FOLD, 'u', 'ÜüÛûÚúÙù');
put(FOLD, 'a', 'ÂâÁáÀàÄäÃãÅå');
put(FOLD, 'e', 'ÉéÈèÊêËë');
put(FOLD, 'n', 'Ññ');
put(FOLD, "'", '‘’‚ʼ′`´');
put(FOLD, '"', '“”„«»');
put(FOLD, '-', '–—‐‑−');
put(FOLD, ' ', '\u00a0\u2002\u2003\u2007\u2009\u202f\u3000\t\r');

put(HOMO, 'a', '\u0430\u0410\u03b1\u0391\u0251');
put(HOMO, 'b', '\u0412\u0432\u0392\u042c\u044c');
put(HOMO, 'c', '\u0441\u0421\u03f2');
put(HOMO, 'd', '\u0501');
put(HOMO, 'e', '\u0435\u0415\u0451\u0401\u0395\u03b5');
put(HOMO, 'g', '\u0261\u0581');
put(HOMO, 'h', '\u04bb\u041d\u0397\u0570');
put(HOMO, 'i', '\u0456\u0406\u0457\u03b9\u0399\u0269');
put(HOMO, 'j', '\u0458\u0408\u03f3');
put(HOMO, 'k', '\u043a\u041a\u03ba\u039a');
put(HOMO, 'l', '\u04cf\u04c0\u217c\u2113\u01c0');
put(HOMO, 'm', '\u043c\u041c\u039c');
put(HOMO, 'n', '\u0578\u03b7\u039d');
put(HOMO, 'o', '\u043e\u041e\u03bf\u039f\u03c3\u0585');
put(HOMO, 'p', '\u0440\u0420\u03c1\u03a1');
put(HOMO, 'q', '\u051b');
put(HOMO, 'r', '\u0433');
put(HOMO, 's', '\u0455\u0405\ua731');
put(HOMO, 't', '\u0442\u0422\u03c4\u03a4');
put(HOMO, 'u', '\u057d\u03c5');
put(HOMO, 'v', '\u03bd\u0475');
put(HOMO, 'w', '\u051d\u0461');
put(HOMO, 'x', '\u0445\u0425\u03c7\u03a7');
put(HOMO, 'y', '\u0443\u0423\u03a5\u04af');
put(HOMO, 'z', '\u0396');

export const INVISIBLE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0000}-\u{e0fff}]/u;

export const homoglyph = (ch) => HOMO.get(ch);

/** Lowercase, strip accents and look-alikes, drop invisible characters. */
export function foldMap(s) {
  let text = '';
  const at = [];
  for (let i = 0; i < s.length;) {
    const cp = s.codePointAt(i);
    if (cp < 128) {
      const c = s[i];
      text += c === 'I' ? 'i' : c === '\t' || c === '\r' ? ' ' : c.toLowerCase();
      at.push(i);
      i += 1;
      continue;
    }
    const ch = String.fromCodePoint(cp);
    if (!INVISIBLE.test(ch)) {
      let r = FOLD.get(ch) ?? HOMO.get(ch);
      if (r === undefined) {
        r = '';
        for (const d of ch.normalize('NFKD').replace(/\p{M}/gu, '')) r += FOLD.get(d) ?? d.toLowerCase();
      }
      for (let k = 0; k < r.length; k++) { text += r[k]; at.push(i); }
    }
    i += ch.length;
  }
  at.push(s.length);
  return { text, at };
}

export const fold = (s) => foldMap(s ?? '').text;

/** Run a global regex over folded text, return spans in the original text. */
export function findSpans(fm, re, limit = 6) {
  const spans = [];
  for (const m of fm.text.matchAll(re)) {
    const s = m.index;
    const e = s + m[0].length;
    if (e > s) spans.push({ start: fm.at[s], end: fm.at[e - 1] + 1, text: m[0], m });
    if (spans.length >= limit) break;
  }
  return spans;
}

const SCRIPTS = [
  ['Cyrillic', /\p{Script=Cyrillic}/u],
  ['Greek', /\p{Script=Greek}/u],
  ['Armenian', /\p{Script=Armenian}/u],
];
export const scriptOf = (ch) => SCRIPTS.find(([, re]) => re.test(ch))?.[0] ?? null;

/** Words that mix Latin letters with look-alikes from another alphabet. */
export function mixedAlphabetWords(s) {
  const out = [];
  for (const m of s.matchAll(/[\p{L}\p{M}\d]+/gu)) {
    const w = m[0];
    if (!/\p{Script=Latin}/u.test(w)) continue;
    const foreign = [...w].filter((c) => scriptOf(c) && HOMO.has(c));
    if (foreign.length) {
      out.push({
        start: m.index, end: m.index + w.length, word: w,
        looksLike: [...w].map((c) => HOMO.get(c) ?? c).join(''),
        foreign: [...new Set(foreign)].map((c) => ({ ch: c, script: scriptOf(c), as: HOMO.get(c) })),
      });
    }
    if (out.length >= 5) break;
  }
  return out;
}

/** Zero-width characters wedged between letters, the way filter-dodging text uses them. */
export function hiddenCharCount(s) {
  const m = s.match(/(?<=[\p{Script=Latin}\d])[\u00ad\u034f\u180e\u200b-\u200f\u2060-\u2064\ufe00-\ufe0e\ufeff\u{e0100}-\u{e01ef}]+(?=[\p{Script=Latin}\d])/gu);
  return m ? m.length : 0;
}

export const hasBidiOverride = (s) => /[\u202d\u202e]/.test(s);

export function shannon(s) {
  const n = {};
  for (const c of s) n[c] = (n[c] ?? 0) + 1;
  return -Object.values(n).reduce((a, k) => a + (k / s.length) * Math.log2(k / s.length), 0);
}

// How surprising is each letter pair (aa, ab, ... zz)? 0 = everyday, 9 = never.
// Counted over an English word list, 4,750 Turkish text messages and 190,000 popular
// domain names, so it knows what words look like and what a random generator produces.
const SURPRISE = '74346546474232749232556744255627761772662793463778582755288229436627935348895826551656187564369446466858'
  + '45335556584342548123655557255623771873672693533867582666275428735426935628785816661777287555268453476938'
  + '45345547884331448323759743155526662554552576452766561656267628534536943437695816641657196347369854478938'
  + '14651777297556239746487848363225362754653686324678575544654757533243923335566517662773397366249243487859'
  + '45555655367555565555055566254426562944342595334579483646267328544633773236695826571673197456259344466948'
  + '44444657485331649223878754166507671975663695565778782555256427656425853567376734353554266544337642456336'
  + '1544255627734424943447677626631765177356379766477754';

/** kkagcug-style names. Tested on 10,000 popular sites it misfires on 1 in 200, all CDNs. */
export function looksRandom(label) {
  const raw = label.replace(/^xn--/, '');
  const s = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (s.length >= 6 && (raw.match(/[a-z]\d|\d[a-z]/gi) ?? []).length >= 5) return true;
  if (s.length < 7) return false;
  let sum = 0;
  for (let i = 1; i < s.length; i++) sum += +SURPRISE[(s.charCodeAt(i - 1) - 97) * 26 + s.charCodeAt(i) - 97];
  return sum / (s.length - 1) >= 4.8;
}

/** Bold or italic look-alike letters from the maths block: 𝗽𝗮𝘆𝗽𝗮𝗹 */
export const styledCount = (s) => (s.match(/[\u{1d400}-\u{1d7ff}\uff21-\uff3a\uff41-\uff5a\u24b6-\u24e9]/gu) ?? []).length;

export const uniq = (arr, key = (x) => x) => {
  const seen = new Set();
  return arr.filter((x) => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; });
};

export const clip = (s, n = 90) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
};
