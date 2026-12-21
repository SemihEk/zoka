// The picture people post: the message, the red marks and the verdict.
import { h, save, boxed } from './dom.js';
import { groupMarks } from './marks.js';
import { strokes, ring } from './ink.js';
import { explain } from '../engine/rules.js';
import { LURES, bite, lureSrc } from './tackle.js';
import { summary } from '../engine/summary.js';

const W = 1080, H = 1350;

/** Break text into lines, remembering where each piece came from. */
function wrap(g, text, width) {
  const lines = [];
  let from = 0;
  while (from < text.length) {
    let end = text.indexOf('\n', from); if (end < 0) end = text.length;
    let start = from;
    do {
      let to = end;
      if (g.measureText(text.slice(start, to)).width > width) {
        let lo = start + 1, hi = to;
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (g.measureText(text.slice(start, m)).width <= width) lo = m; else hi = m - 1; }
        const sp = text.lastIndexOf(' ', lo);
        to = sp > start ? sp + 1 : lo;
      }
      lines.push({ start, end: to }); start = to;
    } while (start < end);
    from = end + 1;
  }
  return lines;
}

/** Line, lure and hook; the bend that is behind the paper is left out. */
function hang(g, { img, l }, x, top) {
  const k = 0.32, b = bite(l), left = x - l.eye * k, y = top + (b - l.hy) * k, hx = left + l.hx * k;
  g.strokeStyle = '#8b929c'; g.lineWidth = 2.5; g.stroke(new Path2D(`M${x} 0V${y + 6}`));
  g.fillStyle = '#0b0c0ecc'; g.beginPath(); g.ellipse(hx, top + b * k - 1, 6, 4, 0, 0, 7); g.fill();
  g.save(); g.beginPath(); g.rect(0, 0, W, top); g.rect(hx, top, W, H); g.clip();
  g.shadowColor = '#0b0c0e40'; g.shadowBlur = 14; g.shadowOffsetX = 6; g.shadowOffsetY = 10;
  g.drawImage(img, left, y, l.w * k, l.h * k); g.restore();
}
// Asked for with CORS so the canvas stays readable; without the picture the card still works.
const fetchLure = (name) => new Promise((ok) => { if (!name) return ok(null); const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => ok({ img, l: LURES[name] }); img.onerror = () => ok(null); img.src = lureSrc(name); });

export function drawCard(r, t, lang, lure) {
  const c = h('canvas', { width: W, height: H, role: 'img', 'aria-label': r.level === 'unknown' ? t.levels[r.level] : `${t.levels[r.level]}, ${r.score}` });
  const g = c.getContext('2d');
  g.fillStyle = '#e6e9ed'; g.fillRect(0, 0, W, H);
  const free = !lure || r.level === 'clear';
  const px = 56, top = free ? 210 : 350, pw = W - 2 * px, ph = H - top - 56, x0 = px + 58, tw = pw - 116;
  g.save(); g.shadowColor = '#0b0c0e40'; g.shadowBlur = 50; g.shadowOffsetY = 20; g.fillStyle = '#fff'; g.fillRect(px, top, pw, ph); g.restore();
  g.fillStyle = '#0b0c0e'; g.font = '400 128px "Funnel Display", sans-serif'; g.letterSpacing = '-6px'; g.fillText('Zoka', px - 6, 150); g.letterSpacing = '0px';
  g.fillStyle = '#51565e'; g.font = '400 28px "Funnel Sans", sans-serif'; g.textAlign = 'right'; g.fillText(t.cardFoot, W - px, 72); g.textAlign = 'left';
  if (!free) hang(g, lure, 660, top);

  const color = r.level === 'clear' ? '#1f2de6' : r.level === 'unknown' ? '#0b0c0e' : '#cf1230';
  // stamp
  g.save(); g.translate(x0, top + 88); g.rotate(-0.06);
  let size = 62; const label = t.levels[r.level];
  do { g.font = `800 ${size}px "Funnel Display", sans-serif`; size -= 2; } while (g.measureText(label).width > tw - 280);
  const lw = g.measureText(label).width, bh = size + 50;
  g.lineCap = 'butt'; g.strokeStyle = g.fillStyle = color; g.lineJoin = 'miter'; g.lineWidth = 8; g.strokeRect(0, 0, lw + 60, bh); g.lineWidth = 3; g.strokeRect(11, 11, lw + 38, bh - 22);
  g.textBaseline = 'middle'; g.fillText(label, 30, bh / 2 + 4); g.restore();
  // grade
  g.lineCap = 'round';
  g.save(); g.translate(px + pw - 128, top + 122); g.strokeStyle = g.fillStyle = color; g.lineWidth = 5; g.stroke(new Path2D(ring(0, 0, 86, 66, r.score + 3)));
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 78px Shantell, cursive'; g.fillText(r.level === 'unknown' ? '?' : String(r.score), 0, -4); g.font = '600 21px Shantell, cursive'; g.fillText(t.risk, 0, 38); g.restore();

  g.textBaseline = 'alphabetic'; g.fillStyle = '#0b0c0e';
  let y = top + 282;
  g.font = '500 35px "Funnel Sans", sans-serif';
  const sum = summary(r, lang);
  for (const l of wrap(g, sum, tw).slice(0, 4)) { g.fillText(sum.slice(l.start, l.end).trimEnd(), x0, y); y += 45; }
  y += 30;

  const groups = groupMarks(r), body = r.body.replace(/[\u202a-\u202e\u2066-\u2069]/g, '�');
  const notes = []; for (const f of r.findings.filter((q) => groups.some((m) => m.findings.includes(q)))) { const e = explain(f, lang).title; if (!notes.includes(e)) notes.push(e); }
  notes.length = Math.min(notes.length, 4);
  const notesTop = top + ph - 44 - notes.length * 50, lh = 56;
  g.font = '400 32px "Funnel Sans", sans-serif';
  if (r.from) { const s = `${r.from.name ? r.from.name + ' ' : ''}<${r.from.address}>`; g.fillStyle = '#51565e'; g.font = '400 27px "Funnel Sans", sans-serif'; g.fillText(s.slice(0, 62), x0, y - 4); y += 54; g.font = '400 32px "Funnel Sans", sans-serif'; }
  let lines = wrap(g, body.slice(0, 4000), tw).filter((l) => body.slice(l.start, l.end).trim());
  const room = Math.max(1, Math.floor((notesTop - y - 20) / lh)), cut = lines.length > room;
  lines = lines.slice(0, room);
  g.fillStyle = '#0b0c0e';
  const at = lines.map((l, i) => { const ly = y + i * lh; const s = body.slice(l.start, l.end).trimEnd(); g.fillText(cut && i === lines.length - 1 ? `${s} …` : s, x0, ly); return { ...l, y: ly, stop: l.start + s.length }; });
  g.strokeStyle = color; g.lineJoin = 'round';
  for (const m of groups.filter((q) => q.where === 'body')) {
    const rects = [];
    for (const l of at) { const a = Math.max(m.start, l.start), b = Math.min(m.end, l.stop); if (b > a) rects.push({ x: x0 + g.measureText(body.slice(l.start, a)).width, y: l.y - 31, w: g.measureText(body.slice(a, b)).width, h: 38 }); }
    if (!rects.length) continue;
    for (const p of strokes(rects, m.rank, m.no * 7)) { g.lineWidth = p.low ? 3 : 4; g.setLineDash(p.low ? [2, 9] : []); g.stroke(new Path2D(p.d)); }
    g.setLineDash([]);
  }
  g.fillStyle = color; g.font = '600 33px Shantell, cursive';
  notes.forEach((n, i) => { let s = n; while (g.measureText(`– ${s}`).width > tw) s = `${s.slice(0, -2)}…`; g.fillText(`– ${s}`, x0, notesTop + 38 + i * 50); });
  return c;
}

export async function openCard(r, t, lang, name) {
  await Promise.allSettled(['800 40px "Funnel Display"', '400 40px "Funnel Display"', '400 32px "Funnel Sans"', '700 40px Shantell'].map((f) => document.fonts.load(f, 'Aşğ')));
  const canvas = drawCard(r, t, lang, await fetchLure(name));
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png'));
  const file = new File([blob], 'zoka.png', { type: 'image/png' });
  const dlg = h('dialog', { 'aria-label': t.shareT });
  const btn = (label, cls, fn) => h('button', { type: 'button', class: `btn ${cls}`, onclick: (e) => fn(e.currentTarget) }, label);
  const acts = [];
  if (!boxed) {
    acts.push(btn(t.saveImg, 'fill', () => save('zoka.png', blob)));
    if (navigator.canShare?.({ files: [file] })) acts.push(btn(t.shareBtn, '', () => navigator.share({ files: [file], text: summary(r, lang) }).catch(() => {})));
    if (self.ClipboardItem) acts.push(btn(t.copyImg, '', async (b) => { const was = b.textContent; try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); b.textContent = t.copied; } catch { b.textContent = t.copyFail; } setTimeout(() => { b.textContent = was; }, 1600); }));
  }
  let shown = canvas, url;
  if (boxed) { url = canvas.toDataURL('image/png'); shown = h('img', { src: url, alt: canvas.getAttribute('aria-label'), style: { display: 'block', 'max-width': '100%', 'max-height': '56dvh', margin: '14px auto' } }); }
  dlg.append(h('h2', null, t.shareT), shown, h('p', { class: 'soft' }, boxed ? t.boxedImg : null, ' ', t.shareWarn), h('div', { class: 'acts' }, acts, btn(t.close, '', () => dlg.close())));
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg); dlg.showModal();
}
