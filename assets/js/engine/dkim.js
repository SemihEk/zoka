// DKIM verification (RFC 6376) with WebCrypto, so we don't have to take the
// Authentication-Results header at its word. Needs the raw message and, for the
// signature itself, the public key from DNS.

import { binToBytes, b64ToBytes, bytesToB64 } from './mime.js';
import { parseTags } from './headers.js';

const unfoldRelaxed = (raw) => {
  const i = raw.indexOf(':');
  const value = raw.slice(i + 1).replace(/\r?\n/g, '').replace(/[ \t]+/g, ' ').trim();
  return `${raw.slice(0, i).trim().toLowerCase()}:${value}`;
};
const canonHeader = (raw, mode) => (mode === 'relaxed' ? unfoldRelaxed(raw) : raw.replace(/\n/g, '\r\n'));

function canonBody(body, mode) {
  let b = body;
  if (mode === 'relaxed') b = b.replace(/[ \t]+/g, ' ').replace(/ \n/g, '\n').replace(/ $/, '');
  b = b.replace(/\n+$/, '');
  if (b === '') return mode === 'relaxed' ? '' : '\r\n';
  return b.replace(/\n/g, '\r\n') + '\r\n';
}

/** Some old records publish a bare PKCS#1 key; WebCrypto only takes SPKI. */
function wrapPkcs1(der) {
  const len = (n) => (n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255]);
  const alg = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const bits = [0x03, ...len(der.length + 1), 0x00, ...der];
  const body = [...alg, ...bits];
  return Uint8Array.from([0x30, ...len(body.length), ...body]);
}

async function importKey(p, algo, hash) {
  const der = b64ToBytes(p);
  if (algo.startsWith('ed25519')) return { key: await crypto.subtle.importKey('raw', der, { name: 'Ed25519' }, false, ['verify']), bits: 256 };
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash };
  let key;
  try { key = await crypto.subtle.importKey('spki', der, alg, false, ['verify']); } catch { key = await crypto.subtle.importKey('spki', wrapPkcs1(der), alg, false, ['verify']); }
  return { key, bits: key.algorithm.modulusLength };
}

/**
 * @param mail       parsed message with `raw` (LF line endings)
 * @param lookupTxt  async (name) => TXT record or null; omit to check only the body
 * @returns [{ domain, selector, body: bool|null, signature: 'valid'|'invalid'|'nokey'|'error'|null, bits }]
 */
export async function verifyDkim(mail, lookupTxt) {
  if (!mail?.raw || !globalThis.crypto?.subtle) return [];
  const headers = mail.headers;
  const cut = mail.raw.indexOf('\n\n');
  const body = cut < 0 ? '' : mail.raw.slice(cut + 2);
  const out = [];
  for (const sig of headers.filter((h) => h.name === 'dkim-signature').slice(0, 4)) {
    const t = parseTags(sig.raw.slice(sig.raw.indexOf(':') + 1));
    const algo = (t.a ?? 'rsa-sha256').toLowerCase();
    const hash = algo.endsWith('sha1') ? 'SHA-1' : 'SHA-256';
    const [hm = 'simple', bm = 'simple'] = (t.c ?? 'simple/simple').toLowerCase().split('/');
    const res = { domain: (t.d ?? '').toLowerCase(), selector: t.s ?? '', algo, body: null, signature: null, bits: null };
    out.push(res);
    try {
      let cb = canonBody(body, bm);
      if (t.l) cb = cb.slice(0, Number(t.l));
      const digest = new Uint8Array(await crypto.subtle.digest(hash, binToBytes(cb)));
      res.body = !!t.bh && bytesToB64(digest) === t.bh.replace(/\s/g, '');
      if (!lookupTxt) continue;

      const txt = await lookupTxt(`${res.selector}._domainkey.${res.domain}`);
      const p = txt && parseTags(txt).p;
      if (!p) { res.signature = 'nokey'; continue; }

      const used = {};
      let data = '';
      for (const name of (t.h ?? '').split(':').map((s) => s.trim().toLowerCase())) {
        const pool = headers.filter((h) => h.name === name && h !== sig);
        const i = pool.length - 1 - (used[name] ?? 0);
        used[name] = (used[name] ?? 0) + 1;
        if (i >= 0) data += canonHeader(pool[i].raw, hm) + '\r\n';
      }
      data += canonHeader(sig.raw.replace(/([;\s]b\s*=)[^;]*/i, '$1'), hm).replace(/\r\n$/, '');
      const { key, bits } = await importKey(p, algo, hash);
      res.bits = bits;
      const sigBytes = b64ToBytes(t.b ?? '');
      let msg = binToBytes(data);
      if (algo.startsWith('ed25519')) msg = new Uint8Array(await crypto.subtle.digest('SHA-256', msg));
      const ok = await crypto.subtle.verify(algo.startsWith('ed25519') ? { name: 'Ed25519' } : 'RSASSA-PKCS1-v1_5', key, sigBytes, msg);
      res.signature = ok && res.body ? 'valid' : 'invalid';
    } catch (e) { res.signature = 'error'; res.error = String(e?.message ?? e); }
  }
  return out;
}
