import { analyze } from './engine/index.js';
import { lookupDomain, dkimKey } from './engine/intel.js';
import { verifyDkim } from './engine/dkim.js';
import { markdown } from './engine/summary.js';
import { SAMPLES, sampleText } from './samples.js';
import { T } from './i18n.js';
import { h, $, copy, boxed, calm } from './ui/dom.js';
import { drawPaper } from './ui/paper.js';
import { drawReport } from './ui/report.js';
import { drawQuiz, resetQuiz } from './ui/quiz.js';
import { lureFor, lureSrc } from './ui/tackle.js';
import { readQr } from './ui/qr.js';
import { openCard } from './ui/share.js';

const MAX = 25 * 1024 * 1024;
const remember = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private mode */ } return null; };
let lang = remember('zoka-lang') ?? (navigator.language?.toLowerCase().startsWith('tr') ? 'tr' : 'en');
if (!T[lang]) lang = 'en';
let input = null, sample = null, opts = {}, turn = 0;

const say = (text) => { $('note').textContent = text ?? ''; };

/** QR codes hidden in pictures attached to a mail. */
async function qrInside(r) {
  const found = new Map();
  for (const f of r.files) {
    const bytes = f.image && r.mail?.attachments[f.index]?.bytes;
    if (!bytes || f.size < 300 || found.size > 8) continue;
    const hit = await readQr(new Blob([bytes], { type: f.type })).catch(() => null);
    if (hit?.length) found.set(f.index, hit);
  }
  return found;
}

async function run(next, { from = null, scroll = false } = {}) {
  const my = ++turn;
  const t = T[lang];
  say(); $('hang').setAttribute('aria-busy', 'true');
  let r;
  try {
    r = await analyze(next, opts);
    if (!r.error && !opts.qr && r.files.some((f) => f.image)) {
      const qr = await qrInside(r);
      if (qr.size) { opts = { ...opts, qr }; r = await analyze(next, opts); }
    }
  } catch (e) { console.error(e); r = { error: 'failed' }; }
  if (my !== turn) return;
  $('hang').setAttribute('aria-busy', 'false');
  if (r.error) return say(t[r.error]);
  input = next; sample = from;
  for (const b of $('chips').children) b.setAttribute('aria-pressed', String(b.dataset.id === from));
  const groups = drawPaper($('hang'), r, t, lang, { sample: !!from, lure: lureFor(from), onShare: () => openCard(r, t, lang, lureFor(from)), onCopy: (b) => copy(markdown(r, lang), b, t.copied) });
  drawReport($('report'), r, t, lang, groups, {
    sample: !!from,
    onLive: () => goLive(r, my),
    onInner: (bytes) => { opts = {}; $('input').value = ''; run({ bytes, name: 'inner.eml' }, { scroll: true }); },
  });
  if (scroll) {
    const narrow = innerWidth < 1020 || innerHeight < 800;
    if (narrow || $('hang').getBoundingClientRect().top < -40) $('hang').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
    $('verdict')?.focus({ preventScroll: true });
  }
}

async function goLive(r, my) {
  const domains = new Map();
  const [, dkim] = await Promise.all([
    Promise.all(r.lookups.slice(0, 8).map(async (d) => { domains.set(d, await lookupDomain(d, { mail: !!r.from?.domain?.endsWith(d) }).catch(() => ({ domain: d, exists: null, failed: true }))); })),
    r.mail && r.hops.length ? verifyDkim(r.mail, dkimKey).catch(() => []) : [],
  ]);
  if (my !== turn) return;
  opts = { ...opts, live: { domains, dkim } };
  await run(input);
  $('live')?.scrollIntoView({ block: 'center', behavior: 'auto' });
}

function openSample(id, scroll) {
  const s = SAMPLES.find((x) => x.id === id);
  const v = s[lang];
  opts = {};
  $('input').value = v.qr ?? sampleText(s, lang);
  return run(v.qr ? { qr: [v.qr] } : { text: $('input').value }, { from: id, scroll });
}

async function openFile(f) {
  const t = T[lang];
  if (f.size > MAX) return say(t.big);
  say(t.reading); opts = {};
  if (/^image\/(?!svg)/.test(f.type)) {
    const codes = await readQr(f).catch(() => null);
    if (!codes?.length) return say(codes ? t.noQr : t.badImg);
    $('input').value = codes.join('\n');
    return run({ qr: codes }, { scroll: true });
  }
  const bytes = new Uint8Array(await f.arrayBuffer());
  $('input').value = /\.(eml|txt)$/i.test(f.name) && f.size < 400_000 ? new TextDecoder().decode(bytes) : '';
  if (/\.txt$/i.test(f.name)) return run({ text: $('input').value }, { scroll: true });
  return run({ bytes, name: f.name, type: f.type }, { scroll: true });
}

function paint() {
  const t = T[lang];
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t[el.dataset.t];
  $('lang').textContent = t.other; $('lang').setAttribute('aria-label', t.otherLabel);
  $('input').placeholder = t.holder;
  $('rawlist').replaceChildren(...t.raw.map((x) => h('li', null, x)));
  $('chips').replaceChildren(...SAMPLES.map((s) => h('button', { type: 'button', 'data-id': s.id, 'aria-pressed': String(s.id === sample), onclick: () => openSample(s.id, true) }, h('span', { class: 'lure' }, lureFor(s.id) ? h('img', { src: lureSrc(lureFor(s.id)), alt: '' }) : null), h('span', null, s[lang].chip))));
  drawQuiz($('quiz'), t, lang);
  $('how').replaceChildren(h('div', null, h('h2', null, t.howH), h('p', { class: 'aside' }, t.howSub)), h('div', { class: 'qs' }, t.howQ.map(([q, a]) => h('div', null, h('h3', null, q), h('p', null, a)))));
  $('foot').replaceChildren(h('b', { class: 'big', 'aria-hidden': 'true' }, 'Zoka'), h('div', null, t.foot.map((x) => h('p', null, x))));
}

$('lang').onclick = () => { lang = lang === 'tr' ? 'en' : 'tr'; remember('zoka-lang', lang); resetQuiz(); paint(); if (sample) openSample(sample); else if (input) run(input); };
$('form').onsubmit = (e) => {
  e.preventDefault(); opts = {};
  const text = $('input').value;
  if (!text.trim()) return say(T[lang].empty);
  const s = SAMPLES.find((x) => x.id === sample);
  if (s && text === (s[lang].qr ?? sampleText(s, lang))) return openSample(s.id, true);
  run({ text }, { scroll: true });
};
$('input').onfocus = () => { if (sample) $('input').select(); };
$('input').onkeydown = (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('form').requestSubmit(); };
$('file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); };

addEventListener('paste', (e) => {
  const f = e.clipboardData?.files[0];
  if (f) { e.preventDefault(); return void openFile(f); }
  const text = e.clipboardData?.getData('text/plain');
  if (!text?.trim()) return;
  // Pasting anywhere is enough; into the box, wait for the text to land.
  if (e.target === $('input')) { setTimeout(() => { opts = {}; run({ text: $('input').value }, { scroll: true }); }); return; }
  e.preventDefault(); $('input').value = text; opts = {}; run({ text }, { scroll: true });
});
let depth = 0;
const files = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
addEventListener('dragenter', (e) => { if (files(e)) { depth++; $('drop').hidden = false; } });
addEventListener('dragleave', (e) => { if (files(e) && --depth <= 0) { depth = 0; $('drop').hidden = true; } });
addEventListener('dragover', (e) => { if (files(e)) e.preventDefault(); });
addEventListener('drop', (e) => { if (!files(e)) return; e.preventDefault(); depth = 0; $('drop').hidden = true; const f = e.dataTransfer.files[0]; if (f) openFile(f); });

paint();
const fromHash = () => SAMPLES.find((s) => location.hash === `#ornek-${s.id}`);
addEventListener('hashchange', () => { const s = fromHash(); if (s) openSample(s.id); });
await Promise.race([Promise.allSettled(['400 17px "Funnel Sans"', '800 30px "Funnel Display"', '400 14px "DM Mono"', '600 16px Shantell'].map((f) => document.fonts.load(f, 'Ağ'))), new Promise((ok) => setTimeout(ok, 900))]);
if (!input) await openSample((fromHash() ?? SAMPLES[0]).id);
if (boxed) window.claude?.hot?.ready?.();
