// A small MIME parser. It works on "binary strings" (one char per byte) so the
// original bytes survive for attachment hashes and DKIM.

import { fold } from './text.js';

export const bytesToBin = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return s;
};
export const binToBytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
export const strToBin = (s) => bytesToBin(new TextEncoder().encode(s));

export function b64ToBytes(s) {
  const clean = s.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/]/g, '');
  const usable = clean.slice(0, clean.length - (clean.length % 4 === 1 ? 1 : 0));
  try { return binToBytes(atob(usable + '='.repeat((4 - (usable.length % 4)) % 4))); } catch { return new Uint8Array(0); }
}
export const bytesToB64 = (u8) => btoa(bytesToBin(u8));

export function qpToBytes(s) {
  const t = s.replace(/=[ \t]*\r?\n/g, '');
  const out = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '=' && /^[0-9a-f]{2}$/i.test(t.slice(i + 1, i + 3))) { out.push(parseInt(t.slice(i + 1, i + 3), 16)); i += 2; } else out.push(t.charCodeAt(i) & 255);
  }
  return Uint8Array.from(out);
}

export function decodeBytes(u8, charset) {
  const cs = String(charset ?? '').trim().replace(/^"|"$/g, '').toLowerCase();
  for (const label of cs && !/ascii/.test(cs) ? [cs, 'utf-8'] : ['utf-8']) {
    try { return new TextDecoder(label, { fatal: true }).decode(u8); } catch { /* try the next one */ }
  }
  // Same as Latin-1 except for the six Turkish letters, a better guess here.
  try { return new TextDecoder('windows-1254').decode(u8); } catch { return bytesToBin(u8); }
}

/** RFC 2047: =?utf-8?B?...?= in headers. Neighbouring words share one byte stream. */
export function decodeWords(v) {
  return v.replace(/=\?[^?\s]+\?[bq]\?[^?]*\?=(?:\s*=\?[^?\s]+\?[bq]\?[^?]*\?=)*/gi, (run) => {
    const words = [...run.matchAll(/=\?([^?\s]+)\?([bq])\?([^?]*)\?=/gi)];
    let out = '', bytes = [], cs = null;
    const flush = () => { if (bytes.length) out += decodeBytes(Uint8Array.from(bytes), cs); bytes = []; };
    for (const [, c, enc, data] of words) {
      const charset = c.split('*')[0].toLowerCase();
      if (charset !== cs) { flush(); cs = charset; }
      bytes.push(...(enc.toLowerCase() === 'b' ? b64ToBytes(data) : qpToBytes(data.replace(/_/g, ' '))));
    }
    flush();
    return out;
  });
}

const headerText = (raw) => {
  const v = raw.slice(raw.indexOf(':') + 1).replace(/\r?\n(?=[ \t])/g, '');
  return decodeWords(/[\x80-\xff]/.test(v) ? decodeBytes(binToBytes(v)) : v).trim();
};

export function splitHeaders(bin) {
  const lines = bin.split('\n');
  const headers = [];
  let i = 0;
  if (/^From \S+/.test(lines[0] ?? '')) i = 1; // mbox separator
  for (; i < lines.length; i++) {
    const line = lines[i];
    if (line === '') { i++; break; }
    if (/^[ \t]/.test(line) && headers.length) headers.at(-1).raw += '\n' + line;
    else if (/^[!-9;-~]+[ \t]*:/.test(line)) headers.push({ name: line.slice(0, line.indexOf(':')).trim().toLowerCase(), raw: line });
    else break; // body started without a blank line
  }
  for (const h of headers) h.value = headerText(h.raw);
  return { headers, body: lines.slice(i).join('\n') };
}

/** `text/html; charset="utf-8"; name*0=...` including RFC 2231 pieces. */
export function parseParams(v) {
  const [head, ...rest] = v.match(/(?:"(?:\\.|[^"\\])*"|[^;"])+/g) ?? [''];
  const params = {};
  const pieces = {};
  for (const p of rest) {
    const m = /^\s*([^=\s]+)\s*=\s*([\s\S]*)$/.exec(p);
    if (!m) continue;
    let val = m[2].trim();
    if (val.startsWith('"')) val = val.replace(/^"|"$/g, '').replace(/\\(.)/g, '$1');
    const k = m[1].toLowerCase();
    const seg = /^(.+?)\*(\d+)?(\*)?$/.exec(k);
    if (!seg) { params[k] = decodeWords(val); continue; }
    (pieces[seg[1]] ??= []).push({ n: +(seg[2] ?? 0), val, enc: !!seg[3] || seg[2] === undefined });
  }
  for (const [k, list] of Object.entries(pieces)) {
    list.sort((a, b) => a.n - b.n);
    let cs = 'utf-8';
    const bin = list.map((p, i) => {
      let s = p.val;
      if (p.enc && i === 0) { const q = s.split("'"); if (q.length >= 3) { cs = q[0] || cs; s = q.slice(2).join("'"); } }
      return p.enc ? s.replace(/%([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))) : s;
    }).join('');
    params[k] = decodeBytes(binToBytes(bin), cs);
  }
  return { value: head.trim().toLowerCase(), params };
}

function parseEntity(bin, depth, budget) {
  const { headers, body } = splitHeaders(bin);
  const get = (n) => headers.find((h) => h.name === n)?.value ?? '';
  const ct = parseParams(get('content-type') || 'text/plain');
  const cd = parseParams(get('content-disposition'));
  const node = {
    headers, body,
    type: ct.value || 'text/plain', params: ct.params,
    disposition: cd.value,
    filename: cd.params.filename || ct.params.name || '',
    cid: get('content-id').replace(/[<>]/g, ''),
    cte: get('content-transfer-encoding').trim().toLowerCase(),
    children: [],
  };
  if (node.type.startsWith('multipart/') && node.params.boundary && depth < 12) {
    const b = node.params.boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|\\n)--${b}(--)?[ \\t]*(?=\\n|$)`, 'g');
    let from = -1;
    for (let m; (m = re.exec(body));) {
      if (from >= 0 && budget.n-- > 0) node.children.push(parseEntity(body.slice(from, m.index).replace(/^\n/, ''), depth + 1, budget));
      from = m[1] ? -1 : re.lastIndex;
      if (m[1]) break;
    }
    if (from >= 0 && budget.n-- > 0 && body.slice(from).trim()) node.children.push(parseEntity(body.slice(from).replace(/^\n/, ''), depth + 1, budget));
  }
  return node;
}

export function bodyBytes(node) {
  if (node.cte === 'base64') return b64ToBytes(node.body);
  if (node.cte === 'quoted-printable') return qpToBytes(node.body);
  return binToBytes(node.body);
}

export function parseAddresses(v) {
  const out = [];
  let cur = '', q = false, angle = false, paren = 0;
  const flush = () => { const a = parseOne(cur); if (a) out.push(a); cur = ''; };
  for (let i = 0; i <= v.length; i++) {
    const ch = v[i];
    if (ch === '\\' && q) { cur += ch + (v[++i] ?? ''); continue; }
    if (ch === '"') q = !q;
    if (!q) {
      if (ch === '<') angle = true;
      if (ch === '>') angle = false;
      if (ch === '(') paren++;
      if (ch === ')') paren = Math.max(0, paren - 1);
      if (ch === undefined || ((ch === ',' || ch === ';') && !angle && !paren)) { flush(); continue; }
      if (ch === ':' && !angle && !paren && !cur.includes('@')) { cur = ''; continue; } // group name
    }
    if (ch !== undefined) cur += ch;
  }
  if (cur) flush();
  return out;
}

function parseOne(s) {
  const t = s.trim();
  if (!t) return null;
  const unq = (x) => x.trim().replace(/^"([\s\S]*)"$/, '$1').replace(/\\(.)/g, '$1').trim();
  let m = /^([\s\S]*?)<\s*([^<>]*?)\s*>/.exec(t);
  let name = '', address = '';
  if (m) { name = unq(m[1]); address = m[2]; } else if ((m = /^(\S+@\S+?)\s*\(([^)]*)\)\s*$/.exec(t))) { address = m[1]; name = m[2]; } else if ((m = /^([\s\S]*?)\s*([^\s<>"]+@[^\s<>"]+)$/.exec(t))) { name = unq(m[1]); address = m[2]; } else name = unq(t);
  address = address.replace(/^mailto:/i, '').trim();
  const at = address.lastIndexOf('@');
  return { name: decodeWords(name), address, domain: at > 0 ? address.slice(at + 1).toLowerCase().replace(/[>\s.]+$/, '') : '' };
}

/** Phishers write `Microsoft team ,_<x@evil.com>` so that simple parsers see no address at all. */
function parseFrom(v) {
  const list = parseAddresses(v);
  const i = list.findIndex((a) => a.domain);
  if (i <= 0) return { from: list, oddFrom: false };
  const name = list.slice(0, i + 1).map((a) => a.name.replace(/^[\s_.,;-]+$/, '')).filter(Boolean).join(', ');
  return { from: [{ ...list[i], name }], oddFrom: true };
}

const normalizeEol = (bin) => bin.replace(/\r\n?/g, '\n');

/** Parse a raw message. `raw` keeps the bytes (LF line ends) for DKIM. */
export function parseEmail(bin, { pasted = false } = {}) {
  const raw = normalizeEol(bin).replace(/^\n+/, '');
  const root = parseEntity(raw, 0, { n: 300 });
  const all = (n) => root.headers.filter((h) => h.name === n).map((h) => h.value);
  const get = (n) => all(n)[0] ?? '';
  const mail = {
    raw, headers: root.headers, all, get,
    ...parseFrom(get('from')),
    sender: parseAddresses(get('sender')),
    replyTo: parseAddresses(get('reply-to')),
    returnPath: parseAddresses(get('return-path'))[0] ?? null,
    to: parseAddresses(get('to')), cc: parseAddresses(get('cc')),
    subject: get('subject'), date: get('date'), messageId: get('message-id'),
    text: '', html: '', attachments: [],
  };
  const texts = [], htmls = [];
  const decode = (node) => decodeBytes(bodyBytes(node), pasted && !/^(base64|quoted-printable)$/.test(node.cte) ? 'utf-8' : node.params.charset);
  const walk = (node, insideAlt) => {
    if (node.children.length) { node.children.forEach((c) => walk(c, node.type === 'multipart/alternative')); return; }
    if (node.type.startsWith('multipart/')) { texts.push(decode(node)); return; }
    const attached = node.disposition === 'attachment' || (!!node.filename && node.disposition !== 'inline');
    if (!attached && node.type === 'text/plain') { texts.push(decode(node)); return; }
    if (!attached && node.type === 'text/html') { htmls.push(decode(node)); return; }
    const bytes = bodyBytes(node);
    if (node.type === 'message/rfc822' && mail.attachments.length < 20) {
      const inner = parseEmail(bytesToBin(bytes));
      mail.attachments.push({ name: node.filename || `${inner.subject || 'message'}.eml`, type: node.type, bytes, size: bytes.length, inner });
      return;
    }
    if (bytes.length || node.filename) mail.attachments.push({ name: node.filename, type: node.type, bytes, size: bytes.length, cid: node.cid, inline: node.disposition === 'inline' || (!!node.cid && !node.filename) || insideAlt });
  };
  walk(root, false);
  mail.text = texts.join('\n').trim();
  mail.html = htmls.join('\n');
  return mail;
}

// ------------------------------------------------- recognising pasted messages

const HEADERISH = /^(delivered-to|received|return-path|authentication-results|arc-[\w-]+|dkim-signature|x-[\w-]+|mime-version|message-id|from|to|cc|subject|date|content-type|reply-to|sender|list-unsubscribe|feedback-id|received-spf|thread-\w+|in-reply-to|references)\s*:/i;
const FORWARD_KEYS = { kimden: 'From', gonderen: 'From', kime: 'To', alici: 'To', konu: 'Subject', tarih: 'Date', gonderilme: 'Date', gonderildi: 'Date', bilgi: 'Cc', from: 'From', to: 'To', subject: 'Subject', date: 'Date', sent: 'Date', cc: 'Cc', 'reply-to': 'Reply-To', yanitla: 'Reply-To', 'yanit adresi': 'Reply-To' };

/** Find where the raw source starts inside a paste (Gmail's page adds a table on top). */
export function findRawStart(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < Math.min(lines.length, 80); i++) {
    if (!HEADERISH.test(lines[i])) continue;
    let hits = 0;
    for (let j = i; j < Math.min(i + 14, lines.length); j++) {
      if (HEADERISH.test(lines[j])) hits++;
      else if (!/^[ \t]/.test(lines[j]) && lines[j] !== '') break;
    }
    if (hits >= 3 || (hits >= 2 && /^(received|delivered-to|return-path|mime-version)/i.test(lines[i]))) return lines.slice(i).join('\n');
  }
  return null;
}

/** A forwarded or copied message: "Kimden: ... Konu: ..." without technical headers. */
export function parseForwarded(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < Math.min(lines.length, 60); i++) {
    const got = {};
    let j = i;
    for (; j < Math.min(i + 10, lines.length); j++) {
      const m = /^\s*\*?([\p{L}-]+(?: [\p{L}]+)?)\*?\s*:\s*(.*)$/u.exec(lines[j]);
      const key = m && FORWARD_KEYS[fold(m[1]).trim()];
      if (!key) break;
      got[key] ??= m[2].replace(/^\*|\*$/g, '').trim();
    }
    if (got.From && Object.keys(got).length >= 2) {
      const from = parseAddresses(got.From.replace(/\[mailto:([^\]]+)\]/i, '<$1>'));
      const mail = {
        forwarded: true, raw: '', headers: [], all: () => [], get: () => '',
        from, sender: [], replyTo: got['Reply-To'] ? parseAddresses(got['Reply-To']) : [], returnPath: null,
        to: got.To ? parseAddresses(got.To) : [], cc: [], subject: got.Subject ?? '', date: got.Date ?? '', messageId: '',
        text: lines.slice(j).join('\n').trim(), html: '', attachments: [],
      };
      return mail;
    }
  }
  return null;
}
