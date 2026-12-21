// Finds links, unwraps the corporate and marketing wrappers around them, and
// takes the address apart piece by piece.

import { parseHost, findLookalike, officialBrand, isIPv4, isIPv6, toUnicode, TLD_BAD, TLD_MEH, misspelled } from './domain.js';
import { BRANDS } from './brands.js';
import { b64ToBytes, decodeBytes } from './mime.js';
import { scriptOf, uniq, looksRandom } from './text.js';

// ------------------------------------------------------------ defang / refang

/** Analysts share dead links: hxxps://evil[.]com. Bring them back to life for parsing. */
export const refang = (s) => s
  .replace(/\bh(?:xx|\*\*|XX)p(s?)(?=\s*[:[])/gi, 'http$1')
  .replace(/\[:\]|\[:\/\/\]/g, (m) => m.slice(1, -1))
  .replace(/\s?(?:\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\))\s?/gi, '.')
  .replace(/\s?(?:\[@\]|\(@\)|\[at\]|\(at\))\s?/gi, '@');

export const defangHost = (h) => h.replace(/\./g, '[.]');
export function defang(url) {
  const m = /^([a-z][\w+.-]*):(\/\/)?([^/?#]*)([\s\S]*)$/i.exec(url);
  if (!m) return defangHost(url);
  if (!m[2]) return `${m[1]}[:]${m[3]}${m[4]}`;
  return `${m[1].replace(/^http/i, 'hxxp')}://${defangHost(m[3])}${m[4]}`;
}

// ------------------------------------------------------------------ extraction

const TLDS = new Set(`com net org info biz io co app dev xyz top shop online site store club live icu buzz cfd sbs click link
bond lol monster rest quest cyou vip work support fun space website tk ml ga cf gq pw cc tv ws us uk de fr nl it es ru tr cn
in br pl ro bg gr cz sk hu at ch be se no fi dk pt ie eu az ge kz ua by ir sa ae qa id vn my sg hk tw jp kr au nz ca mx ar
cl pe gg ly to im is la ai me page today life world news email network center digital cloud host press agency solutions
services systems tech design media group company zone run ink gdn kim stream download win loan men date racing party
trade science country beauty hair makeup skin mom autos boats homes pics lat finance bank money insure mobi name pro
gov edu mil int asia travel jobs museum cam ist istanbul best cool guru wiki one blue red pink black gold green
sale deals express delivery claims tax fyi help care fit vin bio pub bar cafe dog pet ltd llc inc law legal vote`.split(/\s+/));
// Endings that are also everyday words; "gel.de" in an SMS is usually a typo, not a site.
const WORD_TLD = new Set('to is in me it de da be at no so my us la im pro one red best cool help care today life work live link run fit date win'.split(' '));

const STOP = '\\s<>"\'`{}|\\\\^\\u00a0';
const URL_RE = new RegExp(
  `\\b(?:https?|ftp):\\/\\/[^${STOP}]+` +
  `|\\b(?:javascript|vbscript|data):[^\\s<>"']{8,}` +
  `|(?<![@\\p{L}\\d._-])(?:[\\p{L}\\d](?:[\\p{L}\\d-]{0,61}[\\p{L}\\d])?\\.)+[a-z]{2,24}(?![\\p{L}\\d@-])(?::\\d{2,5})?(?:[/?#][^${STOP}]*)?`, 'giu');

export function extractUrls(text) {
  const out = [];
  for (const m of text.matchAll(URL_RE)) {
    let raw = m[0];
    const extra = (open, close) => raw.endsWith(close) && raw.split(close).length > raw.split(open).length;
    while (/[.,;:!?'"»”’…*]$/.test(raw) || extra('(', ')') || extra('[', ']')) raw = raw.slice(0, -1);
    const bare = !/^[a-z]+:/i.test(raw);
    if (bare) {
      const host = raw.split(/[/?#:]/)[0].toLowerCase();
      const tld = host.split('.').at(-1);
      const hasPath = /[/?#]/.test(raw);
      if (!TLDS.has(tld)) continue;
      if (/^(zip|mov)$/.test(tld) && !hasPath) continue;
      if (WORD_TLD.has(tld) && !hasPath && !host.startsWith('www.') && host.split('.').length < 3) continue;
      if (/^\d+(\.\d+)*$/.test(host)) continue;
    }
    out.push({ raw, start: m.index, end: m.index + raw.length, bare });
    if (out.length >= 200) break;
  }
  return out;
}

export const tryUrl = (raw) => {
  const s = raw.trim().replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '');
  try { return new URL(/^[a-z][\w+.-]*:/i.test(s) && !/^[\w.-]+:\d/.test(s) ? s : 'http://' + s); } catch { return null; }
};

// ------------------------------------------------------------------- unwrapping

const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const isAbs = (s) => /^(?:https?:)?\/\/[^/\s]+\.[^\s]+/i.test(s) || /^https?%3a/i.test(s);

function unwrap(u) {
  const h = u.hostname;
  const q = (k) => u.searchParams.get(k);
  if (h.endsWith('safelinks.protection.outlook.com') && q('url')) return { by: 'Microsoft Safe Links', kind: 'scanner', url: q('url') };
  if (h === 'urldefense.proofpoint.com' && q('u')) return { by: 'Proofpoint', kind: 'scanner', url: u.pathname.startsWith('/v1') ? q('u') : dec(q('u').replace(/-/g, '%').replace(/_/g, '/')) };
  if (h === 'urldefense.com' && u.href.includes('/v3/__')) {
    const m = /\/v3\/__([\s\S]*?)__;([^!]*)/.exec(u.href);
    if (m) {
      const bytes = decodeBytes(b64ToBytes(m[2]), 'utf-8');
      let i = 0;
      return { by: 'Proofpoint', kind: 'scanner', url: m[1].replace(/\*(\*[A-Za-z0-9_-])?/g, (_, run) => {
        const n = run ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.indexOf(run[1]) + 2 : 1;
        const s = bytes.slice(i, i + n); i += n; return s;
      }) };
    }
  }
  if (h === 'linkprotect.cudasvc.com' && q('a')) return { by: 'Barracuda', kind: 'scanner', url: q('a') };
  if (/^(www\.)?google\.[a-z.]{2,6}$/.test(h)) {
    if (u.pathname === '/url' && (q('q') || q('url'))) return { by: 'google.com', kind: 'redirect', url: q('q') || q('url') };
    const amp = /^\/amp\/(?:s\/)?(.+)/.exec(u.pathname);
    if (amp) return { by: 'google.com', kind: 'redirect', url: (u.pathname.startsWith('/amp/s/') ? 'https://' : 'http://') + amp[1] + u.search + u.hash };
  }
  if (h === 'www.bing.com' && u.pathname.startsWith('/ck/a') && q('u')?.startsWith('a1')) return { by: 'bing.com', kind: 'redirect', url: decodeBytes(b64ToBytes(q('u').slice(2)), 'utf-8') };
  if (/^(l|lm)\.(facebook|instagram|messenger)\.com$/.test(h) && q('u')) return { by: h, kind: 'redirect', url: q('u') };
  for (const [k, v] of u.searchParams) {
    if (/^(url|u|uri|link|goto|go|to|redirect\w*|redir|r|target|dest\w*|continue|next|return\w*|out|ref_?url|q)$/i.test(k) && isAbs(v)) {
      const url = /^https?%3a/i.test(v) ? dec(v) : v.startsWith('//') ? 'https:' + v : v;
      if (parseHost(tryUrl(url)?.hostname).registered !== parseHost(h).registered) return { by: h, kind: 'redirect', url };
    }
  }
  return null;
}

// --------------------------------------------------------------------- analysis

const SHORT = new Set(`bit.ly bitly.com j.mp tinyurl.com t.co goo.gl ow.ly is.gd v.gd buff.ly rebrand.ly cutt.ly shorturl.at
rb.gy t.ly s.id tiny.cc lnkd.in qrco.de bl.ink urlz.fr clck.ru u.to shorturl.asia soo.gd short.gy dub.sh x.gd surl.li
snip.ly smarturl.it trib.al dlvr.it tr.link cli.re tinu.be shrtco.de adf.ly ouo.io linkvertise.com 2u.pw goo.su
me-qr.com qr.link qrcodes.pro l.ead.me`.split(/\s+/));


const LOGIN = /\b(log-?in|sign-?in|log-?on|verif\w*|secur\w*|auth\w*|account\w*|confirm\w*|update|unlock|wallet|password|webscr|billing|recover\w*|validat\w*|giris\w*|dogrula\w*|onay\w*|guvenli\w*|guncelle\w*|odeme\w*|iade\w*|sifre\w*|basvuru\w*|borc\w*|ceza\w*)\b/g;
const DANGER = /\.(exe|scr|pif|com|bat|cmd|vbs|vbe|js|jse|wsf|wsh|hta|ps1|msi|msix|appinstaller|lnk|iso|img|vhdx?|jar|xll|cpl|reg|dmg|pkg|sh|docm|xlsm|pptm)$/i;

const EMAIL = /^[\w.+%-]+@[a-z\d-]+(?:\.[a-z\d-]+)+$/i;

/** Phishing kits pre-fill the victim's address: https://evil.top/x#dmljdGltQGZpcm1hLmNvbQ== */
function victimEmail(u) {
  const hashy = [];
  const parts = [];
  if (u.hash.length > 5) hashy.push(...u.hash.slice(1).split(/[&/=?]/), u.hash.slice(1));
  for (const [k, v] of u.searchParams) parts.push(v, k);
  parts.push(...u.pathname.split('/'));
  for (const [list, strong] of [[hashy, true], [parts, false]]) {
    for (const p of list) {
      const v = dec(p);
      if (EMAIL.test(v)) return { email: v, encoded: false, strong };
      if (/^[A-Za-z0-9+/_=-]{12,}$/.test(v)) {
        const s = decodeBytes(b64ToBytes(v), 'utf-8');
        if (EMAIL.test(s)) return { email: s, encoded: true, strong: true };
      }
    }
  }
  return null;
}

/**
 * @param raw   the link as written
 * @param ctx   { label, senderReg }: anchor text and the sender's domain
 */
export function analyzeUrl(raw, ctx = {}) {
  const flags = [];
  const flag = (id, vars = {}, sev) => flags.push({ id, vars, sev });
  const chain = [];
  let first = tryUrl(raw);
  if (!first) {
    // http://ðjqe\x9fvv.real-domain.com: junk in front that some mail apps silently drop
    const m = /^\s*(https?):\/\/([^/?#\s]+)([^\s]*)/i.exec(raw);
    const labels = m && /[^\x20-\x7e]/.test(m[2]) && m[2].split('.').filter((l) => /^[a-z0-9-]+$/i.test(l));
    first = labels?.length > 1 ? tryUrl(`${m[1]}://${labels.join('.')}${m[3]}`) : null;
    if (first) flag('url-garbled', { domain: parseHost(first.hostname).registered });
  }
  if (!first) return { raw, bad: true, flags, chain, host: '', info: parseHost(''), defanged: defangHost(raw) };

  if (/^(mailto|tel|sms|cid|about|geo|webcal):$/.test(first.protocol)) {
    return { raw, scheme: first.protocol.slice(0, -1), href: first.href, flags, chain, host: '', info: parseHost(''), defanged: raw, soft: true };
  }
  if (!/^(https?|ftp):$/.test(first.protocol)) {
    // "hhttp://" is a typo; javascript:, data: and ms-search: are not
    if (/^(javascript|vbscript|data|file|blob|ms-[\w-]+|search(-ms)?|intent|shell|ssh|smb):$/.test(first.protocol)) flag('url-scheme', { scheme: first.protocol.slice(0, -1) });
    return { raw, scheme: first.protocol.slice(0, -1), href: first.href, flags, chain, host: '', info: parseHost(''), defanged: defang(raw.slice(0, 120)) };
  }

  let u = first;
  for (let i = 0; i < 6; i++) {
    const w = unwrap(u);
    const next = w && tryUrl(w.url);
    if (!next || !/^https?:$/.test(next.protocol) || next.href === u.href) break;
    chain.push({ by: w.by, kind: w.kind, href: u.href, host: u.hostname });
    u = next;
  }
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const info = parseHost(host);
  const official = officialBrand(host);
  const look = findLookalike(info);

  const hop = chain.findLast((c) => c.kind === 'redirect');
  if (hop && !official && parseHost(hop.host).registered !== ctx.senderReg) flag('url-redirect', { host: hop.host, final: host });

  // What the link pretended to be, before the browser cleaned it up
  const authority = /^[a-z]+:\/\/([^/?#]*)/i.exec(chain.length ? u.href : raw)?.[1] ?? raw.split(/[/?#]/)[0];
  if (/[\u2044\u2215\u29f8\uff0f\u2571]/.test(authority)) flag('url-unicode-slash', { domain: host });
  else if (u.username || /@/.test(authority)) {
    const shown = dec(u.username || authority.split('@')[0]).slice(0, 60);
    const bait = officialBrand(shown.toLowerCase());
    flag('url-userinfo', { shown, host, brand: bait?.name }, bait ? 'critical' : /\.[a-z]{2,}/i.test(shown) ? 'high' : 'medium');
  }

  if (isIPv4(host) || isIPv6(host)) {
    const odd = !authority.includes(host);
    flag('url-ip', { ip: host, odd });
  } else {
    if (look?.how === 'fakegov') flag('link-fakegov', { domain: info.registered });
    else if (look) flag('link-lookalike', { domain: info.registered, brand: look.brand.name, official: look.brand.domains[0], look },
      look.how === 'homoglyph' || look.spelled || look.doubled ? 'critical' : look.how === 'tld' || look.weak ? 'medium' : 'high');
    else if (info.idn) {
      const uni = toUnicode(host);
      const mixed = /[a-z]/.test(uni) && [...uni].some((c) => scriptOf(c));
      flag('punycode-domain', { domain: host, unicode: uni }, mixed ? 'high' : 'info');
    }
    if (SHORT.has(host) && u.pathname.length > 1) flag('url-shortener', { host });
    if (!official) {
      if (TLD_BAD.has(info.tld)) flag('url-tld', { tld: info.tld }, 'medium');
      else if (TLD_MEH.has(info.tld)) flag('url-tld', { tld: info.tld }, 'low');
      if (info.hosting === 'ddns') flag('url-dynamic-dns', { host: info.suffix });
      else if (info.hosting === 'tunnel') flag('url-tunnel', { host: info.suffix });
      else if (info.hosting === 'site' || info.hosting === 'cloud') flag('url-free-host', { host: info.suffix });
    }
    if (/^(ipfs\.io|dweb\.link|cloudflare-ipfs\.com|gateway\.pinata\.cloud|w3s\.link|nftstorage\.link|4everland\.io)$/.test(info.registered) || /\.ipfs\./.test(host) || /^\/ipfs\//.test(u.pathname)) flag('url-ipfs', { host: info.registered });
    if (/^(docs|sites|script)\.google\.com$/.test(host) && /\/(forms|view|macros|d)\//.test(u.pathname) && (host === 'sites.google.com' || /forms|macros/.test(u.pathname))) flag('url-free-host', { host });
    if (/^(forms\.gle|forms\.office\.com|forms\.microsoft\.com|telegra\.ph|linktr\.ee|graph\.org|jotform\.com|form\.jotform\.com|www\.jotform\.com|typeform\.com|formspree\.io)$/.test(host)) flag('url-free-host', { host });
    const m = info.main ?? '';
    if (!official && !look && !info.hosting && !info.idn && looksRandom(m)) flag('url-random', { label: m });
    const slip = !look && !official && !info.hosting ? misspelled(info) : null;
    if (slip) flag('link-misspelled', { domain: info.registered, ...slip });
    if (!look && !official) {
      const path = dec(u.pathname + u.search).toLowerCase();
      const b = BRANDS.find((x) => x.labels.some((l) => l.length >= 5 && new RegExp(`(^|[^a-z])${l}([^a-z]|$)`).test(path)));
      if (b && !b.casual) flag('url-brand-path', { brand: b.name, domain: info.registered });
    }
  }

  const senderOwn = ctx.senderReg && info.registered === ctx.senderReg;
  const who = victimEmail(u);
  if (who && !official && !(senderOwn && !who.encoded) && (who.strong || !/unsub|optout|preference|abonelik/i.test(u.href)))
    flag('url-victim-email', { email: who.email, encoded: who.encoded }, who.strong ? 'high' : 'low');

  if (!official) {
    const words = uniq([...(host + u.pathname).toLowerCase().matchAll(LOGIN)].map((x) => x[0]));
    if (words.length && !look) flag('url-login-words', { words: words.slice(0, 3).join(', ') });
    if (u.protocol === 'http:' && !ctx.bare && words.length) flag('url-http-login', {});
  }
  if (u.port && !['8080', '8443'].includes(u.port)) flag('url-port', { port: u.port });
  const file = dec(u.pathname.split('/').at(-1) ?? '');
  if (/\.apk$/i.test(file)) flag('url-apk', { file });
  else if (DANGER.test(file) && !/\.com$/i.test(file) && !official) flag('url-dangerous-file', { file }, /\.(iso|img|dmg|pkg|sh|js|jar|reg)$/i.test(file) ? 'medium' : undefined);
  if (/%[0-9a-f]{2}/i.test(authority)) flag('url-encoded-host', { host });

  return {
    raw, href: u.href, scheme: u.protocol.slice(0, -1), host, info, chain, flags, look, official,
    unicode: info.unicode !== host ? info.unicode : null,
    path: u.pathname + u.search + u.hash, defanged: defang(u.href),
  };
}

/** Anchor text that itself looks like an address. Returns its host, or null. */
export function labelHost(label) {
  const t = String(label ?? '').trim().replace(/^[<([]+|[>)\]]+$/g, '');
  if (!t || /\s/.test(t.replace(/\s+$/, '')) || t.includes('@')) return null;
  const m = /^(?:https?:\/\/)?((?:[\p{L}\d-]+\.)+[a-z]{2,24})(?=[/?#:]|$)/iu.exec(t);
  if (!m || !TLDS.has(m[1].split('.').at(-1).toLowerCase())) return null;
  return m[1].toLowerCase();
}
