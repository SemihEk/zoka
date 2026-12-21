// The whole pipeline: recognise what was pasted, take it apart, collect
// findings, decide which scam it resembles and turn all of it into a score.
//
// No DOM and no network in here. Live results (DNS, RDAP, DKIM keys) are looked
// up elsewhere and handed in through `opts.live`, so the same function runs in
// the page, in the tests and on a plane.

import { BRANDS, FREEMAIL, ESP } from './brands.js';
import { parseEmail, parseForwarded, findRawStart, strToBin, bytesToBin, decodeBytes } from './mime.js';
import { readHtml } from './html.js';
import { parseHost, orgDomain, officialBrand, isOfficial, findLookalike, isIPv4, isPrivateIp } from './domain.js';
import { extractUrls, analyzeUrl, labelHost, refang, tryUrl, defangHost } from './urls.js';
import { route, authentication, entryHop } from './headers.js';
import { inspectFile, sniff, extOf, isImage } from './files.js';
import { scanText } from './content.js';
import { foldMap, fold, findSpans, clip, uniq, looksRandom, styledCount, mixedAlphabetWords } from './text.js';
import { SEV, RULES } from './rules.js';
import { score, severityOf, weightOf } from './score.js';
import { pickPlaybook } from './playbooks.js';
import { collectIocs } from './ioc.js';

const RANK = Object.fromEntries(SEV.map((s, i) => [s, i]));
export const rankOf = (f) => RANK[severityOf(f)];
const MAX_TEXT = 200_000;

// ------------------------------------------------------------- recognising

const DEFANGED = /\bh(?:xx|\*\*)ps?\s*[:[]|\[\.\]|\(\.\)|\[dot\]|\[:\]/i;
const looksLikeLink = (t) => t.length < 4000 && !/\s/.test(t) && !/^[\w.+-]+@[\w.-]+$/.test(t) &&
  (/^(https?|ftp|javascript|data|vbscript):/i.test(t) || (extractUrls(t)[0]?.start === 0 && extractUrls(t)[0].end >= t.length - 1));

/** Decide what we were given. Never throws. */
export function recognise(input) {
  if (input.qr) return { kind: 'qr', text: input.qr.join('\n'), qr: input.qr };
  if (input.bytes) {
    const { bytes, name = '' } = input;
    const real = sniff(bytes);
    if (extOf(name) === 'msg') return { error: 'msg' };
    const head = bytesToBin(bytes.subarray(0, 60_000));
    if (!real && (/^(eml|mht|txt)$/.test(extOf(name)) || /rfc822/.test(input.type ?? '')) && findRawStart(head)) {
      const bin = bytesToBin(bytes);
      return { kind: 'email', mail: parseEmail(bin.slice(bin.replace(/\r\n?/g, '\n').indexOf(findRawStart(head).slice(0, 200)) > 0 ? bin.search(HEADER_START) : 0)), file: true };
    }
    if (!real && !head.includes('\0') && /^(txt|text|eml|)$/.test(extOf(name))) return recognise({ text: decodeBytes(bytes) });
    return { kind: 'file', text: '', attachment: { name, type: input.type ?? '', bytes, size: bytes.length } };
  }
  const text = String(input.text ?? '').replace(/^\ufeff/, '');
  if (!text.trim()) return { error: 'empty' };
  const raw = findRawStart(text);
  if (raw) {
    const mail = parseEmail(strToBin(raw), { pasted: true });
    if (mail.from.length || mail.subject || mail.text || mail.html) return { kind: 'email', mail };
  }
  const forwarded = parseForwarded(text);
  if (forwarded?.text) return { kind: 'email', mail: forwarded };
  const t = DEFANGED.test(text) ? refang(text) : text;
  if (looksLikeLink(t.trim())) return { kind: 'link', text: t.trim() };
  return { kind: 'message', text: t.replace(/\r\n?/g, '\n').trim(), refanged: t !== text };
}
const HEADER_START = /^(?:delivered-to|received|return-path|x-[\w-]+|mime-version|message-id|from|to|subject|date|authentication-results|dkim-signature)\s*:/im;

// ------------------------------------------------------------------ brands

const SECURITY = /\b(?:hesab|hesap|sifre|parola|guvenlik|dogrula|giris|odeme|kart|fatura|abonelik|uyelik|iade|destek|account|password|security|verif|sign[- ]?in|log[- ]?in|payment|billing|invoice|suspend|locked|subscription|membership|refund|wallet|support\s+team)\w*/;
// Services that deliver other people's words. A DMARC pass here vouches for the courier, not the author.
const RELAY = /^(?:drive-shares[\w-]*|comments-noreply|calendar-\w+|forms-receipts[\w-]*|dse[\w-]*|service|notifications?|no-?reply|invites?|messages?-noreply|noreply-\w+)@(?:[\w.-]+\.)?(?:google\.com|docusign\.(?:net|com)|paypal\.com|github\.com|dropbox\.com|sharepointonline\.com|teams\.microsoft\.com|zoom\.us|wetransfer\.com|adobesign\.com|linkedin\.com)$/i;
const CORPORATE = /\b(?:support|service|security|billing|helpdesk|help desk|it department|admin\w*|account\w*|payroll|human resources|hr|ceo|cfo|director|manager|president|bank\w*|customer|notification|no-?reply|office|legal|destek|musteri|hizmet\w*|guvenlik|mudur\w*|genel mudur|baskan\w*|direktor\w*|insan kaynaklari|muhasebe|bilgi islem|banka\w*|kargo|yonetim\w*|bilgilendirme|kurumsal|avukat\w*|hukuk\w*|icra\w*|savci\w*|rektor\w*|dekan\w*)\b/;

const mentions = (text, fm, b) => {
  const spans = findSpans(fm, new RegExp(b.mention.source, 'g'), 5);
  if (b.cased) for (const m of text.matchAll(new RegExp(b.cased.source, 'g'))) spans.push({ start: m.index, end: m.index + m[0].length });
  return uniq(spans.sort((x, y) => x.start - y.start), (s) => s.start);
};

/**
 * Who does the message say it is? A name counts as an identity when it is the
 * sender's display name, or when a short message opens with it, signs with it or
 * talks about "your account" next to it. A newsletter that merely writes about
 * Microsoft is not pretending to be Microsoft.
 */
function findClaims({ name, subject, body, mail, thread }) {
  const claims = [];
  const mayPose = mail ? !thread && body.length <= 3000 : body.length <= 6000;
  const nameFm = foldMap(name), subFm = foldMap(subject), bodyFm = foldMap(body);
  for (const b of BRANDS) {
    const inName = name ? mentions(name, nameFm, b).length > 0 : false;
    const inSubject = subject ? mentions(subject, subFm, b) : [];
    const inBody = mentions(body, bodyFm, b);
    if (!inName && !inSubject.length && !inBody.length) continue;
    const near = (s) => SECURITY.test(fold(body.slice(Math.max(0, s.start - 60), s.start) + ' ' + body.slice(s.end, s.end + 60)));
    const opens = inBody.some((s) => s.start < 40 && (/^[^\p{L}\d]*$/u.test(body.slice(0, s.start)) || /^\s*[:,'’-]/.test(body.slice(s.end))));
    const signs = body.length < 1200 && inBody.some((s) => s.end > body.trimEnd().length - 30);
    const strong = inName || (mayPose && (b.casual
      ? inBody.some(near) || (inSubject.length > 0 && SECURITY.test(subFm.text))
      : inSubject.length > 0 || opens || signs || inBody.some(near)));
    claims.push({ brand: b, strong, inName, at: [...inSubject.map((s) => ({ where: 'subject', start: s.start, end: s.end })), ...inBody.map((s) => ({ where: 'body', start: s.start, end: s.end }))] });
  }
  // Three or more names in one mail: an article or a shop, not an impostor.
  if (mail && claims.filter((c) => !c.brand.casual).length >= 4) for (const c of claims) c.strong = c.inName;
  return claims.sort((x, y) => (y.inName - x.inName) || (y.strong - x.strong) || ((x.at[0]?.start ?? 1e9) - (y.at[0]?.start ?? 1e9)));
}

// ----------------------------------------------------------------- pipeline

const HOW_SEV = { homoglyph: 'critical', combo: 'high', subdomain: 'high', typo: 'high', tld: 'medium', fakegov: 'high' };
const LURES = ['signin-alert', 'advance-fee', 'urgency', 'account-threat', 'legal-threat', 'debt-lure', 'reward', 'credential-request', 'password-expiry', 'delivery-lure', 'mailbox-lure', 'card-request', 'small-fee', 'app-install'];
const STORES = /(^|\.)(play\.google\.com|apps\.apple\.com|itunes\.apple\.com|appgallery\.huawei\.com|galaxystore\.samsung\.com)$/;

/**
 * @param input { text } | { bytes, name, type } | { qr: [payload] }
 * @param opts  { live: { domains: Map, dkim: [] }, qr: Map(attachment index → [payload]) }
 */
export async function analyze(input, opts = {}) {
  const src = recognise(input);
  if (src.error) return src;
  const { kind, mail } = src;
  const findings = [];
  const add = (id, vars = {}, at = [], sev) => {
    const f = { id, vars, at: at.filter(Boolean) };
    if (sev) f.sev = sev;
    findings.push(f);
    return f;
  };
  const has = (...ids) => findings.some((f) => ids.includes(f.id));
  const sameOrg = (a, b) => !!a && !!b && orgDomain(a) === orgDomain(b);

  // 1 ── what the reader sees
  const html = mail?.html ? readHtml(mail.html.slice(0, 3_000_000)) : null;
  const useHtml = !!html && (html.text.trim().length > 0 || html.links.length > 0);
  const subject = mail?.subject ?? '';
  let body = (useHtml ? html.text : mail ? mail.text : src.text) ?? '';
  const truncated = body.length > MAX_TEXT;
  if (truncated) body = body.slice(0, MAX_TEXT);

  // 2 ── who it says it is from
  const from = mail?.from[0] ?? null;
  const dom = from?.domain || null;
  const senderReg = dom ? orgDomain(dom) : null;
  const free = !!dom && FREEMAIL.has(dom);
  const senderBrand = dom && !free ? officialBrand(dom) : null;
  const senderLook = dom && !free && !senderBrand ? findLookalike(dom) : null;
  const rawMail = !!mail && !mail.forwarded;
  const hops = rawMail ? route(mail) : [];
  const auth = rawMail ? authentication(mail) : null;
  const dkimAligned = !!auth?.dkim.some((d) => d.result === 'pass' && sameOrg(d.domain, dom));
  const spfAligned = auth?.spf?.result === 'pass' && sameOrg(auth.spf.domain, dom);
  const verified = !!dom && !!auth && (auth.dmarc ? auth.dmarc.result === 'pass' : dkimAligned || spfAligned);
  const bulk = rawMail && !!(mail.get('list-id') || /^(list|bulk)$/i.test(mail.get('precedence').trim()));
  const thread = !!mail && (!!(rawMail && (mail.get('in-reply-to') || mail.get('references'))) || /^\s*(re|ynt|aw|sv|rv|antw)\s*:/i.test(subject));
  const ownDkim = opts.live?.dkim?.some((d) => d.signature === 'valid' && sameOrg(d.domain, dom)) ?? false;

  // 3 ── links, wherever they hide
  const links = [];
  const seen = new Map();
  const addLink = (raw, { at = null, label = null, source, bare = false }) => {
    const key = raw.trim();
    const old = seen.get(key + '|' + (label ?? ''));
    if (old) { if (at) old.at.push(at); return old; }
    if (links.length >= 80) return null;
    const l = { ...analyzeUrl(key, { label, senderReg, bare }), label, at: at ? [at] : [], source };
    if (l.soft) return null;
    seen.set(key + '|' + (label ?? ''), l);
    links.push(l);
    return l;
  };
  const mailtos = [];
  const inBody = (s) => ({ where: 'body', start: Math.min(s.start, body.length), end: Math.min(s.end, body.length) });
  if (useHtml) {
    const anchors = html.links.filter((a) => a.href && !/^(#|\/?$)/.test(a.href));
    for (const a of anchors) {
      if (/^mailto:/i.test(a.href)) mailtos.push({ to: a.href.slice(7).split('?')[0].trim(), at: a.end > a.start ? inBody(a) : null });
      else addLink(a.href, { at: a.end > a.start ? inBody(a) : null, label: a.label, source: 'html' });
    }
    for (const u of extractUrls(body)) {
      if (!anchors.some((a) => u.start < a.end && u.end > a.start)) addLink(u.raw, { at: inBody(u), source: 'text', bare: u.bare });
    }
  } else if (kind === 'link') addLink(body, { at: { where: 'body', start: 0, end: body.length }, source: 'text', bare: !/^[a-z]+:/i.test(body) });
  else for (const u of extractUrls(body)) addLink(u.raw, { at: inBody(u), source: kind === 'qr' ? 'qr' : 'text', bare: u.bare });

  // 4 ── attachments
  const files = [];
  const attached = [...(mail?.attachments ?? []), ...(src.attachment ? [src.attachment] : [])];
  for (const [i, att] of attached.entries()) {
    const f = await inspectFile(att);
    f.index = i;
    f.image = isImage(f);
    if (att.inner) f.inner = { subject: att.inner.subject, from: att.inner.from[0]?.address ?? '' };
    f.qr = opts.qr?.get?.(i) ?? [];
    files.push(f);
    const where = { where: 'file', index: i };
    for (const x of f.flags) add(x.id, x.vars, [where], x.sev);
    if (!/^(eml)$/.test(f.ext)) for (const u of f.urls.slice(0, 20)) addLink(u, { at: where, source: 'file' });
    for (const p of f.qr) {
      const u = /^https?:\/\//i.test(p) ? tryUrl(p) : null;
      add('att-qr', { name: f.name, target: u ? u.hostname : clip(p, 60) }, [where]);
      if (u) addLink(p, { at: where, source: 'qr' });
    }
  }

  // 5 ── QR code on its own
  if (kind === 'qr') for (const p of src.qr) {
    const all = [{ where: 'body', start: body.indexOf(p), end: body.indexOf(p) + p.length }];
    const wifi = /^WIFI:.*?S:((?:\\.|[^;])*)/i.exec(p);
    const pay = /^(bitcoin|ethereum|litecoin|tron|solana|dogecoin):([\w]+)/i.exec(p);
    if (wifi) add('qr-wifi', { ssid: wifi[1].replace(/\\(.)/g, '$1') }, all);
    else if (pay) add('qr-pay', { target: clip(pay[2], 24) }, all);
    else if (/^https?:\/\//i.test(p)) add('qr-link', { target: tryUrl(p)?.hostname ?? clip(p, 60) }, all);
    else add('qr-text', { target: clip(p, 160) }, all);
  }

  // 6 ── the words
  const scan = scanText(mail ? [{ where: 'subject', text: subject }, { where: 'body', text: body }] : [{ where: 'body', text: kind === 'message' ? body : '' }]);
  findings.push(...scan.findings);
  const web = links.filter((l) => l.host);
  if (scan.app.length && web.some((l) => !STORES.test(l.host) && !l.official)) add('app-install', {}, scan.app);
  if (scan.archivePw.length && files.some((f) => ['zip', 'rar', '7z'].includes(f.real))) add('archive-password', {}, scan.archivePw);
  if (scan.archivePw.length && web.some((l) => /\.(zip|rar|7z)(\?|#|$)/i.test(l.path ?? ''))) add('archive-password', {}, scan.archivePw);

  // 7 ── the sender
  if (from && dom) {
    const addr = { where: 'from-addr' }, nameAt = { where: 'from-name' };
    if (senderLook?.how === 'fakegov') add('link-fakegov', { domain: senderReg }, [addr]);
    else if (senderLook) add('sender-lookalike', { domain: senderReg, brand: senderLook.brand.name, official: senderLook.brand.domains[0], look: senderLook }, [addr], senderLook.spelled ? 'critical' : HOW_SEV[senderLook.how]);
    const rawDom = from.address.slice(from.address.lastIndexOf('@') + 1);
    if (!/^[a-z0-9_-]+(\.[a-z0-9_-]+)*\.([a-z]{2,24}|xn--[a-z0-9-]+)$/.test(parseHost(dom).host) && !parseHost(dom).ip) add('sender-invalid', { address: clip(from.address, 60) }, [addr]);
    else if (styledCount(rawDom) >= 2) add('sender-styled', { domain: clip(rawDom, 50) }, [addr]);
    else if (parseHost(dom).hosting) add('sender-free-host', { domain: dom }, [addr]);
    else if (!free && !senderBrand && !senderLook && (looksRandom(parseHost(dom).main) || (rawDom.match(/[a-z][A-Z]/g) ?? []).length >= 2)) add('sender-random', { domain: clip(rawDom, 50) }, [addr]);
    const shown = /[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/.exec(from.name ?? '');
    if (shown && !sameOrg(shown[1], dom)) add('display-name-address', { shown: shown[0], actual: from.address }, [nameAt, addr]);
  }
  if (rawMail && from && !dom) add('sender-invalid', { address: clip(from.address || from.name || '?', 60) }, [{ where: 'from-addr' }]);
  if (mail?.oddFrom) add('from-malformed', {}, [{ where: 'from-name' }]);
  const oddName = mixedAlphabetWords(from?.name ?? '')[0];
  if (oddName && !has('mixed-alphabet')) add('mixed-alphabet', { word: oddName.word, latin: oddName.looksLike, ch: oddName.foreign[0].ch, script: oddName.foreign[0].script }, [{ where: 'from-name' }]);
  const claims = findClaims({ name: from?.name ?? '', subject, body, mail: !!mail, thread });
  const claimed = claims.filter((c) => c.strong);
  if (from && dom) {
    const c = claims.find((x) => x.inName);
    if (c && !isOfficial(dom, c.brand) && senderLook?.brand?.id !== c.brand.id && !(free && isOfficial(dom, c.brand))) add('display-name-brand', { brand: c.brand.name, domain: dom }, [{ where: 'from-name' }, { where: 'from-addr' }]);
    else if (free && c) add('display-name-brand', { brand: c.brand.name, domain: dom }, [{ where: 'from-name' }, { where: 'from-addr' }]);
    else if (free && from.name && CORPORATE.test(fold(from.name))) add('freemail-corporate', { name: clip(from.name, 40), domain: dom }, [{ where: 'from-name' }, { where: 'from-addr' }]);
  }
  const reply = mail?.replyTo[0];
  if (reply?.domain && dom && !sameOrg(reply.domain, dom) && !ESP.has(orgDomain(reply.domain))) {
    add('reply-to-mismatch', { reply: reply.address, from: from.address }, [{ where: 'reply-to' }],
      FREEMAIL.has(reply.domain) && !free && !bulk ? 'high' : verified || bulk ? 'low' : 'medium');
  }
  const trap = mailtos.find((m) => m.to.includes('@') && dom && !sameOrg(m.to.split('@').at(-1), dom) && (FREEMAIL.has(m.to.split('@').at(-1).toLowerCase())));
  if (trap && !thread && !bulk && (claims.some((c) => c.strong) || !links.length || LURES.filter((id) => has(id)).length > 1)) add('mailto-trap', { address: trap.to }, mailtos.filter((m) => m.to === trap.to).map((m) => m.at).slice(0, 3));
  if (rawMail) {
    const rp = mail.returnPath;
    if (rp?.domain && dom && !sameOrg(rp.domain, dom) && !ESP.has(orgDomain(rp.domain)) && !verified) add('return-path-mismatch', { rp: rp.address, from: from.address }, [{ where: 'headers' }]);
    const script = mail.headers.find((h) => /^x-(php-originating-script|php-script|php-filename)$/.test(h.name) || (h.name === 'x-mailer' && /leaf\s*php/i.test(h.value)));
    if (script) add('originating-script', { header: script.raw.slice(0, script.raw.indexOf(':')) }, [{ where: 'headers' }]);
    const first = hops.find((h) => h.ip && !h.private);
    if (first?.rdns && /(^|[.-])(dsl|adsl|vdsl|dyn|dynamic|dhcp|pool|cable|ppp|dialup|broadband|res|home)([.-]|\d|$)/i.test(first.rdns) && /\d/.test(first.rdns)) add('received-dynamic', { rdns: first.rdns }, [{ where: 'headers' }]);
    const sent = Date.parse(mail.date), got = hops.find((h) => h.time)?.time;
    if (Number.isFinite(sent) && got && Math.abs(got - sent) > 864e5) add('date-odd', { hours: Math.round(Math.abs(got - sent) / 36e5) }, [{ where: 'headers' }]);

    // 8 ── authentication
    if (auth.planted) add('auth-planted', {}, [{ where: 'headers' }]);
    const h = [{ where: 'headers' }];
    if (dom) {
      if (auth.dmarc?.result === 'fail' || (auth.compauth === 'fail' && auth.dmarc?.result !== 'pass')) add('auth-dmarc-fail', { domain: senderReg }, h);
      if (auth.dmarc?.result !== 'pass') {
        const spf = auth.spf;
        const spfDom = spf?.domain ?? dom;
        if (spf && ['fail', 'softfail'].includes(spf.result)) add('auth-spf-fail', { domain: spfDom, ip: spf.ip ?? entryHop(hops, auth.server)?.ip ?? '?' }, h, spf.result === 'fail' ? undefined : 'medium');
        const bad = auth.dkim.find((d) => ['fail', 'permerror', 'invalid'].includes(d.result));
        if (bad && !dkimAligned) add('auth-dkim-fail', { domain: bad.domain ?? dom }, h);
        if (!verified && !has('auth-dmarc-fail', 'auth-spf-fail', 'auth-dkim-fail') && !auth.dkim.some((d) => d.result === 'pass') && auth.spf?.result !== 'pass' && hops.length) add('auth-none', {}, h);
      }
      if (verified) add('auth-pass', { domain: senderReg }, h);
    }
  }

  // 9 ── what the links do
  // A link to the sender's own site proves nothing when the sender borrowed somebody's name.
  const impostor = has('display-name-brand', 'sender-lookalike', 'sender-random', 'freemail-corporate');
  const trackers = (l) => ESP.has(l.info.registered) || (verified && !impostor && l.info.registered === senderReg);
  const grouped = new Map();
  for (const l of links) for (const f of l.flags) {
    const key = f.id + '|' + JSON.stringify([f.vars.domain, f.vars.host, f.vars.tld, f.vars.file, f.vars.email, f.vars.brand]);
    const g = grouped.get(key);
    if (g) g.at.push(...l.at); else grouped.set(key, add(f.id, f.vars, l.at, f.sev));
  }
  for (const l of web) {
    const shown = labelHost(l.label);
    if (!shown || orgDomain(shown) === l.info.registered) continue;
    const real = officialBrand(shown);
    if (real && isOfficial(l.host, real)) continue; // microsoft.com → login.microsoftonline.com
    const viaScanner = l.chain.some((c) => c.kind === 'scanner') && orgDomain(shown) === l.info.registered;
    if (viaScanner) continue;
    l.shown = shown;
    const own = !real && !impostor && l.info.registered === senderReg;
    add('link-text-mismatch', { shown, actual: l.host }, l.at, trackers(l) || own || (bulk && !real) ? 'low' : real ? 'critical' : 'medium');
  }

  // 10 ── says one name, links to another
  const foreign = (l, b) => !isOfficial(l.host, b) && !(l.official && !l.flags.some((f) => f.id === 'url-free-host')) && !trackers(l) && l.look?.brand?.id !== b.id && l.source !== 'file';
  const main = claimed.find((c) => !(senderBrand && isOfficial(dom, c.brand) && verified)) ?? null;
  if (main && kind !== 'link' && !web.some((l) => isOfficial(l.host, main.brand) && l.at.length && l.flags.length === 0 && web.length === 1)) {
    const off = web.filter((l) => foreign(l, main.brand));
    const ownSite = dom && !free && off.every((l) => l.info.registered === senderReg) && !main.inName;
    if (off.length && !ownSite) add('brand-link-mismatch', { brand: main.brand.name, domain: off[0].info.registered, official: main.brand.domains[0] }, off.flatMap((l) => l.at).slice(0, 4));
  }
  const lures = LURES.filter((id) => has(id)).length;
  if (kind !== 'link' && lures >= (mail ? 2 : 1) && !thread && !bulk && !has('brand-link-mismatch', 'link-lookalike', 'link-fakegov')) {
    const off = web.filter((l) => !l.official && !trackers(l) && !(dom && !free && l.info.registered === senderReg));
    if (off.length) add('unknown-link', { domain: off[0].info.registered }, off.flatMap((l) => l.at).slice(0, 4));
  }
  if ((kind === 'link' || kind === 'qr') && web.length === 1 && web[0].official && !web[0].flags.length) add('link-official', { domain: web[0].info.registered, brand: web[0].official.name }, web[0].at);

  // 11 ── behind the HTML
  if (useHtml) {
    // Old newsletters carry search boxes; only fields worth stealing matter.
    const secret = html.forms.find((x) => x.fields.some((t) => t.type === 'password' || /pass|pwd|\bpin\b|card|cvv|cvc|ssn|sifre|parola|kart|tckn|otp/.test(t.name)));
    if (secret) add('html-form', { target: tryUrl(secret.action)?.hostname || '?' });
    const letters = (body.replace(/\[[^\]\n]*\]/g, '').match(/\p{L}/gu) ?? []).length;
    if (letters < 60 && html.images.some((i) => !i.tracking) && links.length) add('image-only', {}, [], verified ? 'low' : 'medium');
    if (html.splits >= 3) add('html-hidden-text', { n: html.hidden.length, sample: clip(html.hidden[0], 30) }, [], 'medium');
    else if (html.hidden.length >= 6 && !verified) add('html-hidden-text', { n: html.hidden.length, sample: clip(html.hidden[0], 30) }, [], 'low');
    if (html.images.some((i) => i.tracking && /^https?:/i.test(i.src))) add('tracking-pixel');
  }

  // 12 ── live results, if somebody looked them up
  for (const d of opts.live?.dkim ?? []) {
    if (d.signature === 'valid') add('dkim-verified', { domain: d.domain, bits: d.bits ?? '?' }, [{ where: 'headers' }]);
    else if (src.file && d.signature === 'invalid') add(d.body === false ? 'dkim-body-changed' : 'dkim-bad-signature', { domain: d.domain }, [{ where: 'headers' }]);
  }
  const places = (reg) => [...(reg === senderReg ? [{ where: 'from-addr' }] : []), ...links.filter((l) => l.info.registered === reg).flatMap((l) => l.at)].slice(0, 4);
  for (const [domain, r] of opts.live?.domains ?? []) {
    if (typeof r.ageDays === 'number') {
      if (r.ageDays < 120) add('domain-young', { domain, ageDays: r.ageDays, date: r.created.slice(0, 10) }, places(domain), r.ageDays < 14 ? 'critical' : r.ageDays < 45 ? 'high' : 'medium');
      else if (r.ageDays > 1095) add('domain-old', { domain, years: Math.floor(r.ageDays / 365.25), date: r.created.slice(0, 4) }, places(domain));
    }
    // Someone just sent this link, and nobody owns the name: it was made up or already pulled.
    if (r.exists === false) add('domain-missing', { domain }, places(domain), mail ? undefined : 'high');
    else if (domain === senderReg && r.mx === false) add('domain-no-mx', { domain }, [{ where: 'from-addr' }]);
    if (domain === senderReg && !verified && r.dmarc && (r.dmarc.policy === 'none' || r.dmarc.policy === null)) add('dmarc-policy-none', { domain });
  }

  // 13 ── the story behind it
  const kinds = new Set([...claimed.map((c) => c.brand.kind), ...links.map((l) => l.look?.brand?.kind), senderLook?.brand?.kind].filter(Boolean));
  // Real companies misspell their own names too, so spelling alone doesn't make a phishing story.
  const badLink = has('brand-link-mismatch', 'link-text-mismatch', 'link-lookalike', 'link-fakegov') || links.some((l) => l.flags.some((f) => f.id !== 'link-misspelled' && rankOf(f) >= RANK.medium));
  const strongLink = findings.some((f) => ['brand-link-mismatch', 'link-text-mismatch', 'link-lookalike', 'link-fakegov', 'mailto-trap'].includes(f.id) && rankOf(f) >= RANK.high) || links.some((l) => l.flags.some((f) => f.id !== 'link-misspelled' && rankOf(f) >= RANK.high));
  const count = (...ids) => findings.filter((f) => ids.includes(f.id)).length;
  const signals = {
    kind, kinds, badLink, strongLink, link: web.length > 0, freemail: free, thread, count,
    weakFlags: new Set(links.flatMap((l) => l.flags.filter((f) => rankOf(f) === RANK.medium).map((f) => f.id))).size,
    has: (id) => has(id), any: (...ids) => has(...ids), strong: (id) => findings.some((f) => f.id === id && rankOf(f) >= RANK.high),
  };
  const officialOnly = web.length > 0 && web.every((l) => l.official && !l.flags.some((f) => rankOf(f) >= RANK.medium));
  const relayed = (verified || ownDkim) && senderBrand && RELAY.test(from.address) && findings.some((f) => rankOf(f) >= RANK.medium && /^(text|link|file)$/.test(RULES[f.id].cat));
  if (relayed) add('relay', { brand: senderBrand.name }, [{ where: 'from-name' }]);
  const hard = relayed || has('callback', 'gift-cards', 'bank-change', 'advance-fee', 'job-scam', 'device-code', 'remote-access') || findings.some((f) => rankOf(f) === RANK.critical);
  let trust = 1;
  if (!hard) {
    if ((verified || ownDkim) && senderBrand) trust = officialOnly || !web.length ? 0.15 : 0.45;
    else if (!mail && officialOnly) trust = 0.3;
    else if ((verified || ownDkim) && !free && web.every((l) => l.official || trackers(l))) trust = 0.6;
  }
  const density = Math.min(1, Math.max(0.2, 4000 / Math.max(1, body.length)));
  const doubt = findings.reduce((d, f) => d * (1 - weightOf(f)), 1);
  const playbook = trust < 0.5 || doubt > 0.87 || body.length > 12_000 ? null : pickPlaybook(signals);
  const verdict = score(findings, { trust, playbook, density });
  // No trick found is not the same as knowing the site. Without a verified sender to lean on,
  // an address outside the list gets "can't tell", never a clean bill.
  const stranger = mail ? null : web.find((l) => !l.official) ?? null;
  if (stranger && verdict.level === 'clear') verdict.level = 'unknown';

  findings.sort((a, b) => rankOf(b) - rankOf(a) || weightOf(b) - weightOf(a));

  const report = {
    kind, file: !!src.file, refanged: !!src.refanged, truncated,
    mail, from, reply, subject, body, html: useHtml ? { hidden: html.hidden, images: html.images.length } : null,
    links, files, hops, auth, verified, free, senderBrand, senderLook, claimed,
    findings, playbook, trust, ...verdict, stranger: stranger?.info.registered ?? null,
    phones: scan.phones, live: opts.live ?? null,
  };
  report.table = claimTable(report, main);
  report.lookups = lookupTargets(report);
  report.iocs = collectIocs(report);
  return report;
}

/** Rows for "what it says" against "what it is". */
function claimTable(r, main) {
  const rows = [];
  const bad = (...ids) => r.findings.some((f) => ids.includes(f.id));
  if (r.from) {
    rows.push({ id: 'sender', said: r.from.name || r.from.address, real: r.from.address, bad: bad('sender-lookalike', 'display-name-brand', 'display-name-address', 'freemail-corporate', 'auth-dmarc-fail') });
    if (r.reply?.address && r.reply.address.toLowerCase() !== r.from.address.toLowerCase()) rows.push({ id: 'reply', said: r.from.address, real: r.reply.address, bad: bad('reply-to-mismatch') });
  }
  for (const l of uniq(r.links.filter((x) => x.shown), (x) => x.shown + x.host).slice(0, 2)) rows.push({ id: 'link', said: l.shown, real: l.host, bad: true });
  const f = r.findings.find((x) => x.id === 'brand-link-mismatch') ?? r.findings.find((x) => x.id === 'link-lookalike');
  if (f && !rows.some((x) => x.id === 'link')) rows.push({ id: 'site', said: `${f.vars.brand} (${f.vars.official})`, real: r.links.find((l) => l.info.registered === f.vars.domain)?.host ?? f.vars.domain, bad: true });
  else if (!f && main && r.links.some((l) => l.official && isOfficial(l.host, main.brand))) {
    const l = r.links.find((x) => x.official && isOfficial(x.host, main.brand));
    rows.push({ id: 'site', said: main.brand.name, real: l.host, bad: false });
  }
  for (const x of r.files) {
    const m = x.flags.find((y) => ['att-double-ext', 'att-mismatch', 'att-rtlo'].includes(y.id));
    if (m) rows.push({ id: 'file', said: m.id === 'att-rtlo' ? m.vars.shown.replace(/[\u202a-\u202e\u2066-\u2069]/g, '') && visualName(m.vars.shown) : m.id === 'att-double-ext' ? `.${m.vars.fake}` : `.${m.vars.ext}`, real: m.id === 'att-double-ext' ? `.${m.vars.real}` : m.vars.real, kind: m.id, bad: true });
  }
  return rows.slice(0, 6);
}

/** How a name with a right-to-left override shows up on screen. */
function visualName(s) {
  const i = s.search(/[\u202e\u202d]/);
  return i < 0 ? s : s.slice(0, i) + [...s.slice(i + 1).replace(/[\u202a-\u202e\u2066-\u2069]/g, '')].reverse().join('');
}

/** Domain names worth asking about. This list is all that ever leaves the browser. */
function lookupTargets(r) {
  const out = new Set();
  const ask = (info) => { if (info && !info.ip && !info.hosting && info.registered.includes('.') && !officialBrand(info.registered) && !FREEMAIL.has(info.registered) && !ESP.has(info.registered)) out.add(info.registered); };
  if (r.from?.domain) ask(parseHost(r.from.domain));
  if (r.reply?.domain) ask(parseHost(r.reply.domain));
  for (const l of [...r.links].sort((a, b) => b.flags.length - a.flags.length)) ask(l.info);
  return [...out].slice(0, 6);
}

export { defangHost, isIPv4, isPrivateIp };
