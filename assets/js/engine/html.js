// Turns an HTML email into the text a reader sees, and keeps notes on the
// tricks behind it: link targets, forms, hidden text, tracking pixels.
//
// Deliberately not DOMParser: the engine has to run in tests under Node, and a
// tokenizer never fetches a remote image by accident.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bull: '•', middot: '·', laquo: '«', raquo: '»', euro: '€', pound: '£', yen: '¥', cent: '¢', deg: '°', times: '×', shy: '\u00ad', zwnj: '\u200c', zwj: '\u200d', ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', ccedil: 'ç', Ccedil: 'Ç', auml: 'ä', Auml: 'Ä', acirc: 'â', eacute: 'é', egrave: 'è', szlig: 'ß', rarr: '→', larr: '←' };

export const decodeEntities = (s) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8}\d?);?/gi, (m, e) => {
  if (e[0] === '#') {
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : '';
  }
  return NAMED[e] ?? m;
});

const set = (s) => new Set(s.split(' '));
const RAW = set('script style title textarea xmp iframe noembed noframes');
const VOID = set('area base br col embed hr img input link meta param source track wbr');
const BLOCK = set('address article aside blockquote center dd div dl dt fieldset figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section table tbody tfoot thead tr ul');
// Tags that close themselves when a sibling opens, up to the nearest container.
const IMPLICIT = { td: set('table'), th: set('table'), tr: set('table'), li: set('ul ol'), p: set('div td li table blockquote section') };
const HIDDEN = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?:px|pt|em|rem|%)?\s*(?:;|$|!)|opacity\s*:\s*0(?:\.0+)?\s*(?:;|$|!)|mso-hide\s*:\s*all|(?:^|;)\s*max-height\s*:\s*0(?:px)?\s*(?:;|$)/i;
const TINY = /font-size\s*:\s*1(?:px|pt)\b/i;

export function parseAttrs(s) {
  const out = {};
  for (const m of (s ?? '').matchAll(/([^\s=/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g)) {
    out[m[1].toLowerCase()] ??= decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return out;
}

export function readHtml(html) {
  const src = html.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  const lower = src.toLowerCase();
  const out = [];
  let len = 0;
  const push = (c) => { out.push(c); len += c.length; };
  const links = [], images = [], forms = [], hidden = [];
  let scripts = 0, passwords = 0, refresh = null, base = null, splits = 0, cut = false;
  const stack = [];     // open elements: { tag, hidden }
  const anchors = [];   // open <a>
  const isHidden = () => stack.some((e) => e.hidden);

  const emit = (s) => {
    if (cut && /^[\p{L}\d]/u.test(s)) splits++;
    cut = false;
    for (const ch of s) {
      if (/\s/.test(ch)) { if (len && !/\s/.test(out.at(-1))) push(' '); } else push(ch);
    }
  };
  const newline = () => {
    if (!anchors.length) while (out.at(-1) === ' ') { out.pop(); len--; }
    if (len && !(out.at(-1) === '\n' && out.at(-2) === '\n')) push('\n');
  };
  const closeAnchor = () => {
    const a = anchors.pop();
    let e = out.length;
    a.end = len;
    while (e > 0 && a.end > a.start && /\s/.test(out[e - 1])) { a.end -= out[e - 1].length; e--; }
    links.push(a);
  };

  const re = /<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'"<>])*)>|<[!?][^>]*>|[^<]+|</g;
  let m;
  while ((m = re.exec(src))) {
    if (!m[2]) {
      if (m[0][0] === '<' && m[0].length > 1) continue;
      const t = decodeEntities(m[0]);
      if (isHidden()) { if (/[\p{L}\d]/u.test(t)) { hidden.push(t.trim()); cut = /[\p{L}\d]$/u.test(out.at(-1) ?? ''); } } else emit(t);
      continue;
    }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      if (tag === 'a' && anchors.length) closeAnchor();
      const i = stack.findLastIndex((e) => e.tag === tag);
      if (i >= 0) stack.length = i;
      if (BLOCK.has(tag)) newline();
      continue;
    }
    // Browsers never look for tags inside these. Phishing kits rely on scanners that do:
    // <noframes><style></noframes> makes a naive parser swallow the whole mail.
    if (RAW.has(tag)) {
      if (tag === 'script') scripts++;
      const src2 = tag === 'iframe' && parseAttrs(m[3]).src;
      if (src2) links.push({ href: src2.trim(), start: len, end: len });
      const close = lower.indexOf(`</${tag}`, re.lastIndex);
      re.lastIndex = close < 0 ? src.length : close;
      continue;
    }
    if (IMPLICIT[tag]) {
      const i = stack.findLastIndex((e) => e.tag === tag);
      if (i > stack.findLastIndex((e) => IMPLICIT[tag].has(e.tag))) stack.length = i;
    }
    const attrs = parseAttrs(m[3]);
    const style = attrs.style ?? '';
    const bg = /background(?:-image)?\s*:[^;]*url\(\s*['"]?([^'")]+)/i.exec(style)?.[1] ?? attrs.background;
    if (bg && /^(https?:)?\/\//i.test(bg)) images.push({ src: bg, alt: '', tracking: false });
    const hid = 'hidden' in attrs || HIDDEN.test(style) || (TINY.test(style) && tag !== 'td' && tag !== 'table');
    if (tag === 'br' || BLOCK.has(tag)) newline();
    else if (tag === 'td' || tag === 'th') emit(' ');
    if (tag === 'a' && attrs.href !== undefined) anchors.push({ href: attrs.href.trim(), start: len });
    if (tag === 'area' && attrs.href) links.push({ href: attrs.href.trim(), start: len, end: len });
    if (tag === 'img') {
      const small = (v) => v !== undefined && parseInt(v, 10) <= 2;
      images.push({ src: attrs.src ?? '', alt: attrs.alt ?? '', tracking: small(attrs.width) && small(attrs.height) });
      if (anchors.length && !isHidden()) emit(attrs.alt ? `[${attrs.alt}]` : '[img]');
    }
    if (tag === 'form') forms.push({ action: attrs.action ?? '', fields: [] });
    if (tag === 'input') {
      const type = (attrs.type ?? 'text').toLowerCase();
      if (type === 'password') passwords++;
      if (!/^(hidden|submit|button|image|reset)$/.test(type)) forms.at(-1)?.fields.push({ type, name: `${attrs.name ?? ''} ${attrs.placeholder ?? ''} ${attrs.id ?? ''}`.toLowerCase() });
    }
    if (tag === 'meta' && /refresh/i.test(attrs['http-equiv'] ?? '')) refresh = /url\s*=\s*['"]?([^'"]+)/i.exec(attrs.content ?? '')?.[1] ?? refresh;
    if (tag === 'base' && attrs.href) base = attrs.href;
    if (!VOID.has(tag) && !/\/\s*$/.test(m[3])) stack.push({ tag, hidden: hid });
  }
  while (anchors.length) closeAnchor();

  const text = out.join('').replace(/\s+$/, '');
  for (const l of links) {
    l.end = Math.min(l.end, text.length);
    l.start = Math.min(l.start, l.end);
    l.label = text.slice(l.start, l.end).trim();
    if (base && !/^[a-z][\w+.-]*:/i.test(l.href)) { try { l.href = new URL(l.href, base).href; } catch { /* leave it */ } }
  }
  links.sort((a, b) => a.start - b.start);
  return { text, links, images, forms, hidden: hidden.filter(Boolean), splits, scripts, passwords, refresh };
}
