// Static look at attachments. Nothing is ever opened or executed: only names,
// first bytes, archive listings and the text of HTML, SVG and PDF files.

import { bytesToBin } from './mime.js';
import { readHtml } from './html.js';

const at = (b, o, sig) => sig.every((x, i) => b[o + i] === x);
const ascii = (b, o, n) => String.fromCharCode(...b.subarray(o, o + n));

/** What the file really is, from its first bytes. */
export function sniff(b) {
  if (!b?.length) return null;
  if (at(b, 0, [0x4d, 0x5a])) return 'exe';
  if (at(b, 0, [0x50, 0x4b, 3, 4]) || at(b, 0, [0x50, 0x4b, 5, 6])) return 'zip';
  if (at(b, 0, [0xd0, 0xcf, 0x11, 0xe0])) return 'ole';
  if (at(b, 0, [0x25, 0x50, 0x44, 0x46])) return 'pdf';
  if (at(b, 0, [0x4c, 0, 0, 0, 1, 0x14, 2, 0])) return 'lnk';
  if (at(b, 0, [0x52, 0x61, 0x72, 0x21])) return 'rar';
  if (at(b, 0, [0x37, 0x7a, 0xbc, 0xaf])) return '7z';
  if (at(b, 0, [0xe4, 0x52, 0x5c, 0x7b])) return 'one';
  if (at(b, 0, [0x7f, 0x45, 0x4c, 0x46])) return 'elf';
  if (at(b, 0, [0xfe, 0xed, 0xfa]) || at(b, 0, [0xcf, 0xfa, 0xed, 0xfe]) || at(b, 0, [0xca, 0xfe, 0xba, 0xbe])) return 'macho';
  if (at(b, 0, [0x89, 0x50, 0x4e, 0x47])) return 'png';
  if (at(b, 0, [0xff, 0xd8, 0xff])) return 'jpg';
  if (ascii(b, 0, 4) === 'GIF8') return 'gif';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  if (ascii(b, 0, 5) === '{\\rtf') return 'rtf';
  if (b.length > 0x8006 && ascii(b, 0x8001, 5) === 'CD001') return 'iso';
  const head = bytesToBin(b.subarray(0, 2048)).replace(/^(\xef\xbb\xbf|\xff\xfe|\xfe\xff)/, '').replace(/\0/g, '').trimStart().toLowerCase();
  if (/^(<\?xml[^>]*>\s*)?(<!doctype svg[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg/.test(head)) return 'svg';
  if (/^(<!doctype html|<html|<head|<body|<script|<meta|<table|<div|<form)/.test(head)) return 'html';
  if (/^begin:vcalendar/.test(head)) return 'ics';
  return null;
}

const KIND_OF = { exe: 'exe', scr: 'exe', dll: 'exe', com: 'exe', pif: 'exe', cpl: 'exe', msi: 'ole', doc: 'ole', xls: 'ole', ppt: 'ole', msg: 'ole', docx: 'zip', xlsx: 'zip', pptx: 'zip', docm: 'zip', xlsm: 'zip', pptm: 'zip', zip: 'zip', jar: 'zip', apk: 'zip', epub: 'zip', odt: 'zip', pdf: 'pdf', lnk: 'lnk', rar: 'rar', '7z': '7z', one: 'one', png: 'png', jpg: 'jpg', jpeg: 'jpg', gif: 'gif', webp: 'webp', rtf: 'rtf', iso: 'iso', img: 'iso', svg: 'svg', html: 'html', htm: 'html', shtml: 'html', xhtml: 'html', ics: 'ics' };

export const EXEC = new Set('exe scr pif com bat cmd vbs vbe js jse wsf wsh hta ps1 psm1 msi msp msix appx appinstaller jar cpl gadget reg chm url library-ms search-ms settingcontent-ms msc dll xll sh command app apk dmg pkg'.split(' '));
const MACRO = new Set('docm dotm xlsm xltm xlam xlsb pptm potm ppam ppsm sldm'.split(' '));
const DOCY = new Set('pdf doc docx xls xlsx ppt pptx txt jpg jpeg png gif csv rtf htm html mp3 wav zip'.split(' '));

export const extOf = (name) => /\.([a-z0-9_-]{1,20})\s*$/i.exec(name ?? '')?.[1].toLowerCase() ?? '';

/** Names, sizes and encryption flags from the central directory. No unpacking. */
export function zipList(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let e = b.length - 22;
  const min = Math.max(0, b.length - 66000);
  while (e >= min && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < min || e < 0) return [];
  const n = v.getUint16(e + 10, true);
  let p = v.getUint32(e + 16, true);
  const out = [];
  for (let i = 0; i < Math.min(n, 2000) && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i++) {
    const flags = v.getUint16(p + 8, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    const nameBytes = b.subarray(p + 46, p + 46 + nl);
    out.push({
      name: new TextDecoder(flags & 0x800 ? 'utf-8' : 'windows-1254').decode(nameBytes),
      encrypted: !!(flags & 1), method: v.getUint16(p + 10, true),
      csize: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), offset: v.getUint32(p + 42, true),
    });
    p += 46 + nl + xl + cl;
  }
  return out;
}

async function unzipText(b, entry) {
  try {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    if (entry.encrypted || entry.size > 2e6 || v.getUint32(entry.offset, true) !== 0x04034b50) return '';
    const start = entry.offset + 30 + v.getUint16(entry.offset + 26, true) + v.getUint16(entry.offset + 28, true);
    const data = b.subarray(start, start + entry.csize);
    if (entry.method === 0) return new TextDecoder().decode(data);
    if (entry.method !== 8 || typeof DecompressionStream === 'undefined') return '';
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new TextDecoder().decode(new Uint8Array(await new Response(ds).arrayBuffer()));
  } catch { return ''; } // damaged archive
}

export async function sha256(b) {
  if (!globalThis.crypto?.subtle) return null;
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', b));
  return [...d].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const pdfUris = (s) => [...s.matchAll(/\/URI\s*\(((?:\\.|[^\\)])*)\)/g)].map((m) => m[1].replace(/\\([()\\])/g, '$1'));

/** Look at one attachment. Returns { name, ext, real, size, sha256, inside, urls, flags }. */
export async function inspectFile(att) {
  const rawName = att.name || '';
  const flags = [];
  const flag = (id, vars = {}, sev) => flags.push({ id, vars: { name: clean(rawName), ...vars }, sev });
  const clean = (n) => n.replace(/[\u202a-\u202e\u2066-\u2069]/g, '');
  const name = clean(rawName);
  const ext = extOf(name);
  const real = sniff(att.bytes);
  const out = { name: name || att.type, rawName, type: att.type, ext, real, size: att.bytes.length, inside: [], urls: [], flags, inline: !!att.inline, cid: att.cid };
  out.sha256 = await sha256(att.bytes);

  if (/[\u202e\u202d]/.test(rawName)) flag('att-rtlo', { shown: rawName, real: name });
  const parts = name.toLowerCase().split('.');
  const prev = parts.length > 2 ? parts.at(-2).trim() : '';
  if (EXEC.has(ext) || ext === 'lnk') {
    if (DOCY.has(prev)) flag('att-double-ext', { fake: prev, real: ext });
    if (ext === 'lnk') flag('att-lnk'); else flag('att-executable', { ext });
  }
  if (real && KIND_OF[ext] && KIND_OF[ext] !== real && !(real === 'zip' && KIND_OF[ext] === 'zip')) {
    const nasty = ['exe', 'lnk', 'html', 'svg', 'iso', 'elf', 'macho'].includes(real);
    if (!(ext === 'rtf' || (real === 'ole' && ext === 'msi') || (real === 'zip' && ext === 'xls'))) flag('att-mismatch', { ext, real }, real === 'html' && /^(xls|doc)$/.test(ext) ? 'medium' : nasty ? 'critical' : 'high'); // old web apps export HTML tables as .xls
  } else if (real === 'exe' && !EXEC.has(ext)) flag('att-mismatch', { ext: ext || '?', real }, 'critical');
  if (['iso', 'img', 'vhd', 'vhdx'].includes(ext) || real === 'iso') flag('att-disk-image');
  if (ext === 'one' || ext === 'onepkg' || real === 'one') flag('att-onenote');
  if (ext === 'rar' || ext === '7z' || real === 'rar' || real === '7z') flag('att-archive', {}, 'low');

  if (real === 'zip') {
    const list = zipList(att.bytes);
    out.inside = list.map((e) => e.name).slice(0, 60);
    const office = list.some((e) => e.name === '[Content_Types].xml');
    if (list.some((e) => /vbaProject\.bin$/i.test(e.name)) || MACRO.has(ext)) flag('att-macro');
    if (!office && list.some((e) => e.encrypted)) flag('att-archive-encrypted');
    if (!office && ext !== 'apk' && ext !== 'jar') {
      const bad = list.find((e) => EXEC.has(extOf(e.name)) || ['lnk', 'iso', 'img', 'html', 'htm'].includes(extOf(e.name)));
      if (bad) flag('att-archive-danger', { inner: bad.name.split('/').at(-1) });
    }
    if (office) {
      for (const e of list.filter((x) => /\.rels$/i.test(x.name)).slice(0, 30)) {
        const xml = await unzipText(att.bytes, e);
        const m = /<Relationship\b[^>]*TargetMode="External"[^>]*>/gi;
        for (const [rel] of xml.matchAll(m)) {
          const target = /\bTarget="([^"]*)"/i.exec(rel)?.[1] ?? '';
          if (/attachedTemplate|oleObject|frame|subDocument/i.test(rel) && /^(https?|file|\\\\)/i.test(target)) flag('att-template', { target });
          else if (/hyperlink/i.test(rel) && /^https?:/i.test(target)) out.urls.push(target.replace(/&amp;/g, '&'));
        }
      }
    }
  } else if (real === 'ole') {
    const bin = bytesToBin(att.bytes.subarray(0, 4e6)).replace(/\0/g, '');
    if (/_VBA_PROJECT|Macros|VBA/.test(bin)) flag('att-macro');
  } else if (real === 'pdf' || ext === 'pdf') {
    const s = bytesToBin(att.bytes.subarray(0, 8e6));
    const act = ['/JavaScript', '/JS', '/Launch', '/OpenAction', '/AA', '/EmbeddedFile'].filter((k) => new RegExp(`${k}\\b`).test(s));
    if (act.includes('/Launch') || act.includes('/JavaScript') || act.includes('/JS')) flag('att-pdf-active', { what: act.join(', ') });
    out.urls.push(...pdfUris(s));
  } else if (real === 'html' || ['html', 'htm', 'shtml', 'xhtml'].includes(ext)) {
    const s = new TextDecoder('utf-8').decode(att.bytes);
    const doc = readHtml(s);
    if (/\b(atob|createObjectURL|msSaveOrOpenBlob|navigator\.msSaveBlob|new\s+Blob|unescape|fromCharCode|document\.write)\b/.test(s) && doc.scripts) flag('att-html-smuggling');
    if (doc.passwords) flag('att-html-login');
    flag('att-html', {}, doc.passwords ? 'medium' : undefined);
    out.urls.push(...doc.links.map((l) => l.href), ...doc.forms.map((f) => f.action).filter((a) => /^https?:/i.test(a)));
    if (doc.refresh) out.urls.push(doc.refresh);
  } else if (real === 'svg' || ext === 'svg') {
    const s = new TextDecoder('utf-8').decode(att.bytes);
    if (/<script|\bon\w+\s*=|javascript:|foreignObject/i.test(s)) flag('att-svg-script');
    out.urls.push(...[...s.matchAll(/(?:xlink:)?href\s*=\s*["'](https?:[^"']+)/gi)].map((m) => m[1]));
  } else if (real === 'ics' || ext === 'ics') {
    const s = new TextDecoder('utf-8').decode(att.bytes).replace(/\r?\n[ \t]/g, '');
    flag('att-ics', {}, 'low');
    out.urls.push(...[...s.matchAll(/https?:\/\/[^\s\\,;"<>]+/g)].map((m) => m[0]));
  }
  out.urls = [...new Set(out.urls)].slice(0, 40);
  return out;
}

export const isImage = (f) => ['png', 'jpg', 'gif', 'webp'].includes(f.real) || /^image\/(png|jpe?g|gif|webp|bmp)/i.test(f.type ?? '');
