// Indicators of compromise: the bits a security team wants to block or search
// for. Official domains, the reader's own address and free mail providers are
// left out on purpose; blocking gmail.com helps nobody.

import { officialBrand, isPrivateIp, isIPv4 } from './domain.js';
import { FREEMAIL, ESP } from './brands.js';
import { defang, defangHost } from './urls.js';
import { entryHop } from './headers.js';
import { severityOf } from './score.js';

const WALLET = [
  ['btc', /\b(?:bc1[a-z0-9]{25,62}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b/g],
  ['eth', /\b0x[a-fA-F0-9]{40}\b/g],
  ['trx', /\bT[1-9A-HJ-NP-Za-km-z]{33}\b/g],
];

export function collectIocs(r) {
  const out = [];
  const seen = new Set();
  const add = (type, value, note = '') => {
    const v = String(value ?? '').trim();
    if (!v || seen.has(type + v.toLowerCase())) return;
    seen.add(type + v.toLowerCase());
    const safe = type === 'url' ? defang(v) : type === 'email' ? v.replace('@', '[@]').replace(/\.(?=[^.]*$)/, '[.]') : /^(domain|ip)$/.test(type) ? defangHost(v) : v;
    out.push({ type, value: v, defanged: safe, note });
  };
  const known = (d) => !d || officialBrand(d) || FREEMAIL.has(d) || ESP.has(d);
  const shady = r.level !== 'clear' && r.level !== 'unknown';

  for (const l of r.links) {
    if (!l.host || l.official && !l.flags.length) continue;
    if (l.info.ip) add('ip', l.host, 'link');
    else if (!known(l.info.registered)) add('domain', l.host, 'link');
    if (!l.official || l.flags.length) add('url', l.href, 'link');
  }
  if (r.from?.address && !(r.verified && r.senderBrand) && shady) {
    add('email', r.from.address, 'sender');
    if (!known(r.from.domain)) add('domain', r.from.domain, 'sender');
  }
  if (r.reply?.address && r.reply.address !== r.from?.address && shady) {
    add('email', r.reply.address, 'reply-to');
    if (!known(r.reply.domain)) add('domain', r.reply.domain, 'reply-to');
  }
  // The last outside server that handed the mail over is the only one the reader's own server vouches for.
  const hop = entryHop(r.hops, r.auth?.foreign ? null : r.auth?.server);
  if (hop && isIPv4(hop.ip) && !isPrivateIp(hop.ip) && shady && !(r.verified && r.senderBrand)) add('ip', hop.ip, 'sent from');
  for (const f of r.files) {
    if (f.sha256 && f.size && !f.image && !f.inner) add('sha256', f.sha256, f.name);
  }
  if (shady) for (const [coin, re] of WALLET) for (const m of r.body.matchAll(re)) add('wallet', m[0], coin);
  if (shady && r.findings.some((f) => /^(callback|call-number|remote-access|fake-police)$/.test(f.id))) for (const p of r.phones) add('phone', p.value, 'in text');
  return out;
}

const csv = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
// Spreadsheets run cells that start with = + - @ as formulas.
const cell = (s) => csv(/^[=+\-@\t]/.test(s) ? "'" + s : s);

export const iocText = (list) => list.map((i) => i.defanged).join('\n');
export const iocCsv = (list) => ['type,value,note', ...list.map((i) => [i.type, i.value, i.note].map((x) => cell(String(x))).join(','))].join('\n');
export const iocJson = (r) => JSON.stringify({
  tool: 'zoka', version: 1, analysed: new Date().toISOString(),
  verdict: r.level, score: r.score, scam: r.playbook?.id ?? null,
  findings: r.findings.map((f) => ({ id: f.id, severity: severityOf(f) })),
  indicators: r.iocs.map(({ type, value, note }) => ({ type, value, note })),
}, null, 2);
