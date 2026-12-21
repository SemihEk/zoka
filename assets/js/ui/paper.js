// The sheet on the hook: verdict, message, red pen, margin notes.
import { h, s, calm } from './dom.js';
import { tackle } from './tackle.js';
import { groupMarks } from './marks.js';
import { strokes, ring } from './ink.js';
import { explain } from '../engine/rules.js';
import { summary } from '../engine/summary.js';

const SHOWN = 20000;
const visible = (t) => t.replace(/[\u202a-\u202e\u2066-\u2069]/g, '�');

export function drawPaper(host, r, t, lang, { sample, lure, onShare, onCopy }) {
  const groups = groupMarks(r);
  const mail = r.kind === 'email';
  const clip = r.body.length > SHOWN;
  const text = document.createTextNode(visible(clip ? r.body.slice(0, SHOWN) : r.body));
  const body = h('div', { class: 'bodytext' }, text, clip ? ' …' : null);
  const spots = { body: text };
  const row = (label, ...kids) => h('div', null, h('dt', null, label), h('dd', null, ...kids));
  const spot = (key, value, cls) => { const n = document.createTextNode(visible(value)); spots[key] = n; return h('span', { class: cls }, n); };
  const files = r.files.map((f, i) => { const el = h('li', null, f.name || t.unnamed); spots['file' + i] = el; return el; });

  const ink = s('svg', { class: 'inkpad', 'aria-hidden': 'true' });
  const nums = h('div');
  const notes = h('ol', { class: 'notes', 'aria-hidden': 'true' });
  const msg = h('div', { class: 'msg' },
    mail && r.from ? h('dl', { class: 'heads' },
      row(t.from, r.from.name ? spot('from-name', r.from.name) : null, ' ', spot('from-addr', r.from.address, 'addr')),
      r.reply?.address && r.reply.address !== r.from.address ? row(t.replyTo, spot('reply-to', r.reply.address, 'addr')) : null,
      r.subject ? row(t.subject, h('b', null, spot('subject', r.subject))) : null) : null,
    body, files.length ? h('ul', { class: 'clips', 'aria-label': t.files }, files) : null, ink, nums, notes);
  const more = h('button', { type: 'button', class: 'btn more', hidden: true, onclick: () => { msg.classList.remove('fold'); more.hidden = true; } }, t.showAll);
  const count = h('b', null, r.level === 'unknown' ? '?' : String(r.score));
  const sheet = h('article', { class: `sheet lv-${r.level}`, 'aria-label': t.result },
    h('div', { class: 'verdict' },
      h('p', { class: 'kind' }, sample ? t.sampleTag : null, sample ? ' ' : null, t.kinds[r.kind]),
      h('h2', { class: 'stamp', id: 'verdict', tabindex: '-1' }, t.levels[r.level]),
      h('div', { class: 'grade' }, s('svg', { viewBox: '0 0 112 92', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { d: ring(56, 46, 52, 41, r.score + 3), fill: 'none', stroke: 'currentColor', 'stroke-width': 2.8, 'stroke-linecap': 'round' })), count, h('small', null, t.risk)),
      h('p', { class: 'sum' }, summary(r, lang))), msg, more,
    h('div', { class: 'sheetfoot' },
      h('button', { type: 'button', class: 'btn fill', onclick: onShare }, t.shareCard),
      h('button', { type: 'button', class: 'btn', onclick: (e) => onCopy(e.currentTarget) }, t.copyReport)));
  // Nothing found: the lure is reeled in and the sheet lies free.
  const free = !lure || r.level === 'clear';
  const on = lure ?? 'gumus', fresh = host.dataset.on !== on + free;
  host.dataset.on = on + free;
  host.classList.toggle('free', free);
  // The line and the lure swing together with the sheet.
  host.replaceChildren(h('div', { class: 'swing' }, sheet, tackle(on, free)));

  const rangeOf = (g) => {
    const target = spots[g.where === 'file' ? 'file' + g.index : g.where];
    if (!target) return null;
    const range = document.createRange();
    if (target.nodeType === 3) {
      const len = target.length;
      if (g.start >= len) return null;
      range.setStart(target, g.start); range.setEnd(target, Math.min(g.end, len));
    } else range.selectNodeContents(target);
    return range;
  };
  /** The sheet may be mid-swing; measure it as if it hung still. */
  function layout() {
    const moving = host.querySelector('.swing')?.getAnimations?.() ?? [];
    const times = moving.map((a) => a.currentTime);
    moving.forEach((a) => { a.currentTime = a.effect.getComputedTiming().endTime; });
    measure();
    moving.forEach((a, i) => { a.currentTime = times[i]; });
  }
  function measure() {
    if (!msg.offsetWidth) return;
    sheet.classList.toggle('wide', sheet.clientWidth >= 620 && matchMedia('(min-width: 760px)').matches);
    const base = msg.getBoundingClientRect();
    ink.setAttribute('width', base.width); ink.setAttribute('height', base.height);
    ink.replaceChildren(); nums.replaceChildren(); notes.replaceChildren();
    let i = 0, floor = 0;
    const told = new Set();
    const wide = sheet.classList.contains('wide');
    const margin = parseFloat(getComputedStyle(msg).paddingRight) || 0;
    for (const g of groups) {
      const range = rangeOf(g);
      if (!range) continue;
      const rects = [];
      for (const q of range.getClientRects()) {
        if (q.width < 2) continue;
        const b = { x: q.left - base.left, y: q.top - base.top, w: q.width, h: q.height };
        const prev = rects.at(-1);
        if (prev && Math.abs(prev.y - b.y) < 4) prev.w = Math.max(prev.w, b.x + b.w - prev.x); else rects.push(b);
      }
      if (!rects.length) continue;
      const style = { '--i': String(Math.min(i, 14)) };
      const layer = s('g', { 'data-no': g.no });
      for (const p of strokes(rects, g.rank, g.no * 7)) layer.append(s('path', { d: p.d, pathLength: p.low ? null : 1, class: p.low ? 'lo' : null, style }));
      ink.append(layer);
      const top = g.findings[0], ex = explain(top, lang);
      const real = g.findings.find((x) => x.id === 'link-text-mismatch')?.vars.actual ?? null;
      const hot = (on) => () => { layer.classList.toggle('hot', on); };
      const last = rects[0];
      nums.append(h('a', { class: 'num', href: `#f${g.no}`, 'aria-label': `${g.no}: ${ex.title}`, title: ex.title, style: { ...style, left: `${Math.min(last.x + last.w + (g.rank >= 4 && rects.length === 1 ? 8 : 0), base.width - margin - 14)}px`, top: `${last.y}px` }, onmouseenter: hot(true), onmouseleave: hot(false), onfocus: hot(true), onblur: hot(false) }, String(g.no)));
      if (wide && notes.children.length < 9 && g.rank >= 2 && !told.has(top.id + real)) {
        told.add(top.id + real);
        const li = h('li', { style }, `${g.no}. ${ex.title}`, real ? h('small', null, `→ ${real}`) : null);
        notes.append(li);
        const y = Math.max(floor, rects[0].y - 2);
        li.style.top = `${y}px`; floor = y + li.offsetHeight + 12;
      }
      i++;
    }
    msg.style.minHeight = floor ? `${floor + 8}px` : '';
  }
  if (msg.offsetHeight > 900) { msg.classList.add('fold'); more.hidden = false; }
  layout();
  let width = sheet.clientWidth;
  const ro = new ResizeObserver(() => { if (!sheet.isConnected) return ro.disconnect(); if (sheet.clientWidth !== width) { width = sheet.clientWidth; sheet.classList.remove('anim'); layout(); } });
  ro.observe(sheet);
  document.fonts?.addEventListener?.('loadingdone', () => { if (sheet.isConnected) layout(); }, { once: true });
  if (!calm()) {
    sheet.classList.add('anim');
    host.classList.remove('sway', 'tug'); void host.offsetWidth; host.classList.add(fresh ? 'sway' : 'tug');
    const t0 = performance.now();
    // "Can't tell" shows a question mark, not a count.
    if (r.level !== 'unknown') {
      const tick = (now) => { const k = Math.min(1, Math.max(0, (now - t0) / 700)); count.textContent = String(Math.round(r.score * (1 - (1 - k) ** 3))); if (k < 1 && sheet.isConnected) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
      setTimeout(() => { count.textContent = String(r.score); }, 900);
    }
  }
  return groups;
}
