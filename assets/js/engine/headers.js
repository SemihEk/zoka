// Reads the technical envelope of an email: who handled it on the way and what
// the receiving server concluded about the sender.

import { isIPv4, isPrivateIp, orgDomain } from './domain.js';

const stripComments = (s) => {
  let out = '', d = 0;
  for (const c of s) { if (c === '(') d++; else if (c === ')') d = Math.max(0, d - 1); else if (!d) out += c; }
  return out;
};

export function parseReceived(v) {
  const s = v.replace(/\s+/g, ' ').trim();
  const semi = s.lastIndexOf(';');
  const body = semi >= 0 ? s.slice(0, semi) : s;
  const t = Date.parse(stripComments(semi >= 0 ? s.slice(semi + 1) : '').trim());
  const from = /^from\s+(\S+)(?:\s+(\((?:[^()]|\([^()]*\))*\)))?/i.exec(body);
  const inner = from?.[2] ?? '';
  const ip = /\[(?:IPv6:)?([0-9a-f:.]+)\]/i.exec(inner)?.[1]
    ?? (inner.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) ?? []).find(isIPv4)
    ?? /\(\s*((?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4})\s*\)/i.exec(inner)?.[1]
    ?? /^\[?((?:\d{1,3}\.){3}\d{1,3})\]?$/.exec(from?.[1] ?? '')?.[1] ?? null;
  const rdns = /^\(\s*(?:HELO\s+)?([a-z0-9][\w.-]*\.[a-z]{2,})\b/i.exec(inner)?.[1] ?? null;
  const proto = /\bwith\s+([\w-]+)/i.exec(stripComments(body))?.[1] ?? null;
  return {
    helo: from?.[1]?.replace(/^\[|\]$/g, '') ?? null, rdns, ip,
    by: /\bby\s+([^\s;()]+)/i.exec(body)?.[1] ?? null,
    proto, tls: /TLS|ESMTPS/i.test(body),
    for: /\bfor\s+<?([^\s<>;]+@[^\s<>;]+)>?/i.exec(body)?.[1] ?? null,
    time: Number.isFinite(t) ? t : null,
    private: ip ? isPrivateIp(ip) : false, raw: s,
  };
}

/** Oldest hop first, with the waiting time between servers. */
export function route(mail) {
  const hops = mail.all('received').map(parseReceived).reverse().slice(0, 30);
  for (let i = 0; i < hops.length; i++) {
    const p = hops[i - 1];
    hops[i].delay = i && p.time && hops[i].time ? Math.round((hops[i].time - p.time) / 1000) : null;
  }
  return hops;
}

/** RFC 8601. Only the top-most header counts: senders can plant fake ones below. */
export function parseAuth(v) {
  const segs = v.replace(/\s+/g, ' ').split(';').map((s) => s.trim()).filter(Boolean);
  const out = { server: null, spf: null, dkim: [], dmarc: null, compauth: null, arc: null };
  if (segs.length && !/^[\w-]+\s*=/.test(segs[0])) out.server = segs.shift().split(' ')[0];
  for (const seg of segs) {
    const m = /^([\w-]+)\s*=\s*([a-z]+)/i.exec(seg);
    if (!m) continue;
    const method = m[1].toLowerCase(), result = m[2].toLowerCase();
    const prop = (k) => new RegExp(`${k.replace('.', '\\.')}\\s*=\\s*"?([^\\s;()"]+)`, 'i').exec(stripComments(seg))?.[1] ?? null;
    const dom = (x) => (x ? x.slice(x.lastIndexOf('@') + 1).toLowerCase() : null);
    if (method === 'spf') out.spf = { result, domain: dom(prop('smtp.mailfrom') ?? prop('smtp.helo')), ip: /(?:sender IP is|designate[sd]?|does not designate)\s+([0-9a-f:.]+)/i.exec(seg)?.[1] ?? null };
    else if (method === 'dkim') out.dkim.push({ result, domain: dom(prop('header.d') ?? prop('header.i')), selector: prop('header.s') });
    else if (method === 'dmarc') out.dmarc = { result, domain: dom(prop('header.from')), policy: /\bp=(\w+)/i.exec(seg)?.[1]?.toLowerCase() ?? null };
    else if (method === 'compauth') out.compauth = result;
    else if (method === 'arc') out.arc = result;
  }
  return out;
}

const org = (h) => (h ? orgDomain(h.toLowerCase()) : null);
const EMPTY = { server: null, spf: null, dkim: [], dmarc: null, compauth: null, arc: null };

/** Was this result written by a server that really handled the mail? */
function ownResult(mail, header, parsed) {
  const i = mail.headers.indexOf(header);
  const received = mail.headers.map((h, k) => ({ k, by: h.name === 'received' ? parseReceived(h.value).by : null })).filter((h) => h.by);
  const above = received.filter((h) => h.k < i);
  if (!above.length) return true; // nothing sits higher than the last server
  const next = received.find((h) => h.k > i);
  const by = [...above, ...(next ? [next] : [])].map((h) => h.by);
  if (!parsed.server) return by.some((b) => /(outlook|office365|exchangelabs)\.com$/i.test(b)); // Microsoft leaves its name out
  return by.some((b) => org(b) === org(parsed.server));
}

export function authentication(mail) {
  const own = mail.headers.filter((h) => h.name === 'authentication-results');
  const ar = own.map((h) => h.value);
  const arc = mail.all('arc-authentication-results').map((v) => v.replace(/^\s*i=\d+\s*;\s*/, ''));
  const src = ar[0] ?? arc[0];
  let res = src ? parseAuth(src) : { ...EMPTY };
  res.found = !!src;
  if (own[0] && !ownResult(mail, own[0], res)) res = { ...EMPTY, found: false, foreign: true };
  if (!res.spf) {
    const r = mail.get('received-spf');
    const m = /^\s*(\w+)/.exec(r);
    if (m) res.spf = { result: m[1].toLowerCase(), domain: /domain of (?:\S+@)?([\w.-]+)/i.exec(r)?.[1] ?? null, ip: /client-ip=([0-9a-f:.]+)/i.exec(r)?.[1] ?? null };
  }
  // A second server name among the results means someone added their own.
  res.planted = (res.foreign && /=\s*pass/i.test(ar[0])) || ar.length > 1 && new Set(ar.map((v) => parseAuth(v).server).filter(Boolean)).size > 1 && ar.slice(1).some((v) => /=\s*pass/i.test(v)) && /=\s*(fail|none|softfail)/i.test(ar[0]);
  return res;
}

export const parseTags = (v) => Object.fromEntries(
  v.replace(/\r?\n/g, '').split(';').map((p) => { const i = p.indexOf('='); return i < 0 ? null : [p.slice(0, i).trim().toLowerCase(), p.slice(i + 1).trim()]; }).filter(Boolean));

export function dkimSignatures(mail) {
  return mail.headers.filter((h) => h.name === 'dkim-signature').map((h) => {
    const t = parseTags(h.raw.slice(h.raw.indexOf(':') + 1));
    return { domain: (t.d ?? '').toLowerCase(), selector: t.s ?? '', algo: t.a ?? 'rsa-sha256', header: h };
  });
}

/**
 * The hop where the mail entered the reader's own mail system. Its IP is the
 * real sender; anything after it is the reader's own servers.
 */
export function entryHop(hops, server) {
  const usable = (h) => h.ip && !h.private;
  const at = server && hops.findLast((h) => h.by?.toLowerCase() === server.toLowerCase() && usable(h));
  if (at) return at;
  const org = (x) => (x ? orgDomain(x) : null);
  return hops.findLast((h) => usable(h) && ![h.helo, h.rdns].some((x) => org(x) && org(x) === org(h.by))) ?? hops.findLast(usable) ?? null;
}
