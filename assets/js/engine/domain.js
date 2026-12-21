// Everything about host names: where the registrable part starts, whether the
// name is written with foreign letters, and which brand it is pretending to be.

import { BRANDS } from './brands.js';
import { homoglyph, scriptOf } from './text.js';

// A small public-suffix list. The full one is 230 kB; these cover the endings
// that actually show up, and unknown country codes fall back to a rule below.
const SUFFIX = new Set(`com.tr net.tr org.tr gov.tr edu.tr k12.tr bel.tr gen.tr web.tr biz.tr info.tr av.tr dr.tr
pol.tr tsk.tr kep.tr name.tr tel.tr tv.tr nc.tr co.uk org.uk ac.uk gov.uk ltd.uk plc.uk me.uk net.uk nhs.uk sch.uk
com.au net.au org.au edu.au gov.au id.au co.nz net.nz org.nz govt.nz ac.nz co.jp ne.jp or.jp ac.jp go.jp
com.br net.br org.br gov.br com.cn net.cn org.cn gov.cn edu.cn co.in net.in org.in gov.in ac.in com.mx gob.mx org.mx
com.ar gob.ar com.co gov.co com.pe gob.pe com.ve com.ec com.uy co.za org.za gov.za co.kr or.kr go.kr ac.kr
com.sg gov.sg edu.sg com.my gov.my com.hk gov.hk com.tw gov.tw co.id go.id or.id ac.id web.id com.ph gov.ph com.vn gov.vn
co.th in.th go.th ac.th co.il org.il gov.il ac.il com.ua gov.ua net.ua com.ru msk.ru spb.ru com.pk gov.pk com.bd
com.eg com.sa gov.sa com.ae gov.ae com.kw com.qa com.ng gov.ng co.ke go.ke com.gh com.pl net.pl org.pl gov.pl com.pt
com.es org.es gob.es com.ro co.rs gov.rs com.az gov.az com.ge gov.ge com.kz com.cy com.gr`.split(/\s+/));
const SLD = new Set('com net org gov edu ac co or ne go mil gob gen web biz info sch ltd plc'.split(' '));

// Places where anyone can publish a page in a minute. Each customer gets a
// subdomain, so the registrable name is one level deeper.
export const HOSTING = {
  site: `onmicrosoft.com github.io gitlab.io netlify.app vercel.app pages.dev web.app firebaseapp.com glitch.me surge.sh render.com
    onrender.com herokuapp.com 4everland.app wixsite.com wixstudio.com weebly.com webflow.io framer.website framer.app framer.ai
    notion.site carrd.co godaddysites.com square.site mystrikingly.com strikingly.com blogspot.com wordpress.com
    webnode.page webnode.com.tr 000webhostapp.com jimdosite.com ucraft.net canva.site my.canva.site yolasite.com
    ghost.io tumblr.com myshopify.com hostingersite.com site123.me lovable.app replit.app repl.co bolt.host`.split(/\s+/),
  cloud: `azurewebsites.net azurestaticapps.net cloudapp.net cloudapp.azure.com blob.core.windows.net web.core.windows.net
    appspot.com run.app cloudfunctions.net workers.dev r2.dev cloudfront.net s3.amazonaws.com amplifyapp.com
    storage.googleapis.com firebasestorage.googleapis.com web.app.goo.gl azurefd.net digitaloceanspaces.com ondigitalocean.app fly.dev railway.app vultrobjects.com linodeobjects.com`.split(/\s+/),
  tunnel: 'ngrok.io ngrok.app ngrok-free.app ngrok-free.dev trycloudflare.com loca.lt serveo.net lhr.life'.split(' '),
  ddns: `duckdns.org ddns.net no-ip.org no-ip.biz hopto.org zapto.org sytes.net servehttp.com serveftp.com redirectme.net
    myftp.org dynu.net dynu.com freeddns.org ddnsfree.com mywire.org accesscam.org`.split(/\s+/),
};
const HOST_KIND = new Map(Object.entries(HOSTING).flatMap(([k, list]) => list.map((d) => [d, k])));

export const isIPv4 = (h) => /^(\d{1,3}\.){3}\d{1,3}$/.test(h) && h.split('.').every((n) => +n < 256);
export const isIPv6 = (h) => /^\[?[0-9a-f:.]*:[0-9a-f:.]*\]?$/i.test(h) && h.includes(':');

export function isPrivateIp(ip) {
  if (isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b < 128);
  }
  return /^(::1|fe80:|fc|fd|::$)/i.test(ip);
}

/** RFC 3492 punycode decoder. The URL class only converts the other way. */
export function punyDecode(input) {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  let n = 128, i = 0, bias = 72;
  const out = [];
  const d = input.lastIndexOf('-');
  if (d > 0) for (const c of input.slice(0, d)) out.push(c.charCodeAt(0));
  for (let p = d > 0 ? d + 1 : 0; p < input.length;) {
    const oldi = i;
    for (let w = 1, k = base; ; k += base) {
      if (p >= input.length) return null;
      const c = input.charCodeAt(p++);
      const digit = c >= 48 && c < 58 ? c - 22 : c >= 65 && c < 91 ? c - 65 : c >= 97 && c < 123 ? c - 97 : base;
      if (digit >= base || digit > Math.floor((0x7fffffff - i) / w)) return null;
      i += digit * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < t) break;
      w *= base - t;
    }
    const len = out.length + 1;
    let delta = i - oldi;
    delta = oldi === 0 ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / len);
    let k = 0;
    for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
    bias = Math.floor(k + ((base - tMin + 1) * delta) / (delta + skew));
    n += Math.floor(i / len);
    i %= len;
    if (n > 0x10ffff) return null;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

export const toUnicode = (host) => host.split('.').map((l) => (l.startsWith('xn--') ? punyDecode(l.slice(4)) ?? l : l)).join('.');

/** Split a host into subdomain, registrable domain and public suffix. */
export function parseHost(raw) {
  let host = String(raw ?? '').toLowerCase().replace(/\.$/, '');
  if (isIPv4(host) || isIPv6(host)) return { host, ip: true, registered: host, sub: '', main: host, tld: '', suffix: '' };
  if (/[^\x00-\x7f]/.test(host)) { try { host = new URL('http://' + host).hostname; } catch { /* keep as typed */ } }
  const labels = host.split('.').filter(Boolean);
  if (labels.length < 2) return { host, registered: host, sub: '', main: labels[0] ?? '', tld: '', suffix: '', unicode: toUnicode(host) };
  let n = 1;
  let kind = null;
  for (let k = Math.min(4, labels.length - 1); k >= 2; k--) {
    const s = labels.slice(-k).join('.');
    if (HOST_KIND.has(s)) { n = k; kind = HOST_KIND.get(s); break; }
    if (SUFFIX.has(s)) { n = k; break; }
  }
  // s3.eu-west-1.amazonaws.com and friends
  if (n === 1 && /\.s3[.-][\w-]+\.amazonaws\.com$/.test('.' + host)) { n = 4; kind = 'cloud'; }
  const last = labels.at(-1);
  if (n === 1 && last.length === 2 && labels.length > 2 && SLD.has(labels.at(-2))) n = 2;
  n = Math.min(n, labels.length - 1);
  const suffix = labels.slice(-n).join('.');
  const registered = labels.slice(-(n + 1)).join('.');
  return {
    host, registered, suffix, tld: last, hosting: kind,
    main: labels.at(-(n + 1)),
    sub: labels.slice(0, -(n + 1)).join('.'),
    unicode: toUnicode(host), idn: host.includes('xn--'),
  };
}

export const orgDomain = (h) => parseHost(h).registered;

export const isOfficial = (host, brand) => {
  const h = String(host).toLowerCase();
  if (brand.gov && /\.gov\.tr$/.test(h)) return true;
  // google.de, amazon.com.au: the two names that own their label in nearly every country
  if (/^(google|amazon)$/.test(brand.id) && new RegExp(`(^|\\.)${brand.id}\\.(com?\\.)?[a-z]{2}$`).test(h)) return true;
  return brand.domains.some((d) => h === d || h.endsWith('.' + d));
};
export const officialBrand = (host) => BRANDS.find((b) => isOfficial(host, b)) ?? null;

// Endings that sell for a dollar and keep turning up in abuse reports.
export const TLD_BAD = new Set('top icu buzz cfd sbs click bond lol monster rest quest cyou vip tk ml ga cf gq zip mov gdn loan win men stream download review date racing party trade science country kim work xyz pw cam beauty hair makeup skin'.split(' '));
export const TLD_MEH = new Set('shop online site store live club fun space website link support pro info biz ws cc su'.split(' '));

// ---------------------------------------------------------------- look-alikes

const SKEL = { 0: 'o', 1: 'l', i: 'l', '|': 'l', 5: 's', $: 's', 3: 'e', 4: 'a', '@': 'a', 7: 't', 8: 'b', 9: 'g' };
const latin = (s) => [...s].map((c) => homoglyph(c) ?? c).join('');

/** Two names with the same skeleton look the same at a glance. */
export const skeleton = (label) =>
  latin(label.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i'))
    .replace(/[0-9i|$@]/g, (c) => SKEL[c] ?? c)
    .replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd');

const noMarks = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i');

/** Edit distance where swapping two neighbours counts as one mistake. */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p2 = [];
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
    }
    if (Math.min(...c) > max) return max + 1;
    [p2, p] = [p, c];
  }
  return p[b.length];
}

// Words scammers glue to a brand name: paypal-secure, pttkargotakip, garanti-musteri
const AFFIX = `secure security login logon signin sign verify verification verified account accounts acc update updates
support help helpdesk service services center centre team online web app apps mail email id user client customer
billing bill invoice payment payments pay refund refunds bank banking wallet unlock alert alerts notice notification
shipping delivery deliver redelivery redeliver package parcel pkg track tracking customs post express cargo office portal auth
authentication confirm confirmation reset password recovery recover restore claim gift giftcard free bonus promo
promotion reward rewards prize winner airdrop event vip shop store sale deal info contact live chat member status
tr us uk eu de global official com net org gov my new get go the
giris girisi guvenlik guvenli dogrulama dogrula onay onayi onayla odeme odemesi iade iadesi kargo kargom kargonuz
takip takibi gonderi teslimat teslim adres adresi guncelle guncelleme destek destegi musteri indirim indirimi indirimleri firsat firsati firsatlari outlet magaza magazasi market yetkili hizmet hizmetleri
islem islemleri sorgu sorgula sorgulama borc borcu ceza cezasi hgs ogs trafik gecis ihlal kampanya hediye cekilis
puan basvuru basvurusu yardim kredi kart kartim sube subesi internet mobil sifre vergi devlet edevlet portali
sistem sistemi aktivasyon yenileme abonelik fatura faturasi uyelik kimlik vatandas emekli ikramiye bilgi
bilgilendirme ihale burs aidat iptal merkezi merkez resmi turkiye`.split(/\s+/);
const AFFIX_RE = new RegExp(`^(?:${[...new Set(AFFIX)].sort((a, b) => b.length - a.length).join('|')}|\\d+)+$`);
const affixy = (s) => s !== '' && AFFIX_RE.test(s);

// Ordinary words that happen to be one letter away from a brand.
const COMMON = new Set('cloud clouds stream streams stead apply apples google goggle amazing chased getit steals outlooks discards'.split(' '));

// The brand list can't name every train line and hotel. For the rest there is spelling:
// when a name only makes sense as ordinary words once a doubled letter is dropped
// (polishttrainss), say so.
const PLAIN = `account address agency air airline airlines airport airways apartment apartments arena art auto baltic bank beach bed bike
black blue board boat bonus book booking bookings books box british bus business buy campus car card care cargo cars cash center central centre
change charge check checkin choice church cinema city class clean clear clinic coach coffee college company concert connect control cottage
country credit cruise daily data dental design digital direct discount doctor dollar double dream drive driver driving easy east education
electric energy english estate euro europe event events exchange express family farm fashion fast ferries ferry festival finance find fine first fit
flight flights flower flowers food football forest free french fresh friend friends furniture future game games garden german gold good grand
green group guide health heating help hill holiday holidays home homes hospital hostel hostels hotel hotels house housing insurance invest
italian italy jobs kids kitchen lake land language latvia law learn legal library life light line lines lithuania living loan loans local london
lounge luggage luxury market master media medical metro mobile money mortgage motor motors mountain museum music national nature news night
nordic north office offer offers online open order orders outlet palace paper paris park parking parts party pass passenger passport pay
people personal pharmacy phone photo pizza planet planning plus poland polish polska pool post power press price prices private property public
quick radio rail rails railway railways real red rent rental rentals rentacar report rescue reservation reservations resort restaurant ride river road
room rooms route royal running safe sale sales school science sea seat seats service services ship shipping shoes shop shopping simple
sky small smart social solar solution solutions source south spanish speed sport sports spring star station stay stop store street student
studio studios summer sun super supply swiss system taxi team tech tennis theatre ticket tickets time tour tourism tours tower town toy toys trade
traffic trail train trains transfer transfers transit transport travel travels trip trips turkey turkish university vacation valley video villa villas
visa visit warsaw watch water weather wedding west white wild wine winter woman women wood work world young your
bilet biletler otel oteller tatil ucak ucus otobus tren seyahat tur turlar araba arac kiralama kiralik emlak ev evler yemek okul hastane
eczane sigorta haber spor moda mobilya bahce cicek kitap oyun saat gozluk ayakkabi giyim taksit anadolu istanbul ankara izmir antalya`.split(/\s+/);
const squeeze = (s) => s.replace(/(.)\1+/g, '$1');
const WORDS = new Set([...PLAIN, ...AFFIX].filter((w) => w.length > 2));
const SQUEEZED = new Map([...WORDS].map((w) => [squeeze(w), w]));
const LONGEST = Math.max(...[...WORDS].map((w) => w.length));
/** Fewest dictionary words that spell the whole string, or null. */
function spell(s, dict) {
  const best = [[]];
  for (let i = 1; i <= s.length; i++) for (let j = Math.max(0, i - LONGEST); j <= i - 3; j++) {
    const w = best[j] && dict(s.slice(j, i));
    if (w && (!best[i] || best[i].length > best[j].length + 1)) best[i] = [...best[j], w];
  }
  return best[s.length] ?? null;
}
/** polishttrainss → polishtrains. Null when the name is spelled fine or isn't made of known words. */
export function misspelled(hostOrInfo) {
  const h = typeof hostOrInfo === 'string' ? parseHost(hostOrInfo) : hostOrInfo;
  if (h.ip || h.idn || !h.main || h.main.length < 9 || h.main.length > 40) return null;
  const written = h.main.replace(/-/g, '');
  if (!/^[a-z]+$/.test(written) || !/(.)\1/.test(written) || spell(written, (w) => (WORDS.has(w) ? w : null))) return null;
  const words = spell(squeeze(written), (w) => SQUEEZED.get(w));
  if (!words || words.length < 2 || !words.some((w) => w.length > 4)) return null;
  // Only extra letters count: that is how a copy is made when the real name is taken.
  const right = words.join('');
  return right.length < written.length ? { written: h.main, right } : null;
}

// Brand names that are also plain words. "garanti.com" proves nothing on its own.
const WORDY = new Set('turkiye garanti ziraat office sahibinden emniyet apple steam chase wise ledger adobe zoom amazon'.split(' '));
const LABELS = BRANDS.flatMap((b) => b.labels.map((l) => ({ b, l, sk: skeleton(l), wordy: WORDY.has(l) })));

function swapPairs(label, brand) {
  const pairs = [];
  let i = 0, j = 0;
  while (i < label.length && j < brand.length) {
    if (label[i] === brand[j]) { i++; j++; continue; }
    const two = label.slice(i, i + 2);
    if ((two === 'rn' && brand[j] === 'm') || (two === 'vv' && brand[j] === 'w') || (two === 'cl' && brand[j] === 'd')) {
      pairs.push({ a: two, b: brand[j] }); i += 2; j++; continue;
    }
    if (skeleton(label[i]) === skeleton(brand[j])) {
      pairs.push({ a: label[i], b: brand[j], script: scriptOf(label[i]) }); i++; j++; continue;
    }
    break;
  }
  return pairs.filter((p, k) => pairs.findIndex((q) => q.a === p.a && q.b === p.b) === k);
}

/**
 * Which brand is this host dressed up as?
 * how: homoglyph | combo | subdomain | typo | tld
 */
export function findLookalike(hostOrInfo) {
  const h = typeof hostOrInfo === 'string' ? parseHost(hostOrInfo) : hostOrInfo;
  if (h.ip || !h.main || officialBrand(h.host)) return null;
  const main = toUnicode(h.main);
  const tokens = main.split(/[-_]/).filter(Boolean);
  const flat = tokens.join('');
  const subTokens = toUnicode(h.sub).split(/[.\-_]/).filter(Boolean);
  const hits = [];
  const add = (rank, how, b, l, extra = {}) => hits.push({ rank, how, brand: b, label: l, ...extra });

  for (const { b, l, sk, wordy } of LABELS) {
    if (l.length >= 4) {
      for (const t of new Set([main, flat, ...tokens])) {
        if (t !== l && t.length >= 4 && skeleton(t) === sk && !(wordy && noMarks(t) === l)) add(0, 'homoglyph', b, l, { pairs: swapPairs(t, l) });
      }
      // paypa1secure, rnicrosoftonline-login
      if (l.length >= 6 && !flat.startsWith(l)) {
        for (let k = l.length - 2; k <= l.length + 2 && k < flat.length; k++) {
          const head = flat.slice(0, k);
          if (skeleton(head) === sk && affixy(flat.slice(k))) { add(0, 'homoglyph', b, l, { pairs: swapPairs(head, l) }); break; }
        }
      }
    }
    if (tokens.includes(l) || flat === l) {
      const rest = tokens.filter((t) => t !== l);
      if (!tokens.includes(l)) add(1, noMarks(b.name.toLowerCase()) === main ? 'tld' : 'typo', b, l, { written: main });
      else if (!rest.length) { if (!wordy && (l.length > 3 || TLD_BAD.has(h.tld))) add(2, 'tld', b, l); } else if (rest.every(affixy)) add(1, 'combo', b, l, { words: rest });
      else if (l.length > 4 && !wordy) add(3, 'combo', b, l, { words: rest, weak: true });
    } else if (l.length >= 5 && flat.length > l.length) {
      const rest = flat.startsWith(l) ? flat.slice(l.length) : flat.endsWith(l) ? flat.slice(0, -l.length) : null;
      if (rest && affixy(rest)) add(1, 'combo', b, l, { words: [rest] });
      else if (l.length >= 6 && !wordy) {
        const i = flat.indexOf(l);
        const parts = i < 0 ? [] : [flat.slice(0, i), flat.slice(i + l.length)].filter(Boolean);
        if (i > 0 && parts.every(affixy)) add(1, 'combo', b, l, { words: parts });
      }
    }
    if (subTokens.includes(l)) {
      // paypal.com.x.ru is a trick; github.company.com is just how companies name servers
      const spelled = b.domains.some((d) => `.${h.sub}.`.includes(`.${d}.`));
      const rest = subTokens.filter((t) => t !== l);
      if (spelled || (rest.length && rest.some(affixy))) add(1, 'subdomain', b, l, { spelled });
      else if (l.length > 3 && !wordy && !/^(work|tech)$/.test(b.kind)) add(2, 'subdomain', b, l, { weak: true });
    }
    // polishttrainss: the right letters in the right order, some of them twice
    if (l.length >= 7 && !wordy) {
      const t = [flat, ...tokens].find((x) => x !== l && squeeze(x) === squeeze(l));
      if (t) add(0, 'typo', b, l, { written: t, doubled: true });
    }
    if (l.length >= 6 && !wordy) {
      for (const t of new Set([flat, ...tokens])) {
        // pcloud, hicloud and qcloud are real companies
        if (t.length < 5 || t === l || COMMON.has(t) || (l === 'icloud' && t.endsWith('cloud'))) continue;
        if (editDistance(skeleton(t), sk, 1) === 1) add(4, 'typo', b, l, { written: t });
      }
    }
  }
  if (!hits.length) {
    // "e-devlet-gov-tr.xyz" style: borrows the word gov without being one
    if (/(^|[-.])gov([-.]|$)/.test(h.host.slice(0, -(h.suffix.length + 1))) && !/\.gov(\.\w\w)?$/.test(h.host)) return { how: 'fakegov', brand: null, rank: 1 };
    return null;
  }
  return hits.sort((x, y) => x.rank - y.rank || y.label.length - x.label.length)[0];
}
