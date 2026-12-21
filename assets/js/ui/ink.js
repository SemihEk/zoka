// Red pen strokes. A small seeded wobble keeps them looking hand made, and the
// same on every redraw.
const rnd = (seed) => { let x = seed * 9301 + 49297; return () => { x = (x * 9301 + 49297) % 233280; return x / 233280 - 0.5; }; };
const f = (n) => n.toFixed(1);

export function line(x, y, w, seed, lift = 0) {
  const r = rnd(seed), n = Math.max(2, Math.round(w / 70));
  let d = `M${f(x - 2)} ${f(y + r() * 2)}`;
  for (let i = 1; i <= n; i++) d += `Q${f(x + (w * (i - 0.5)) / n)} ${f(y + r() * 4 - lift)} ${f(x + (w * i) / n + (i === n ? 3 : 0))} ${f(y + r() * 2.4 - lift)}`;
  return d;
}
export function wave(x, y, w, seed) {
  const r = rnd(seed), n = Math.max(2, Math.round(w / 9)), step = w / n;
  let d = `M${f(x)} ${f(y)}`;
  for (let i = 0; i < n; i++) d += `q${f(step / 2)} ${f((i % 2 ? 1 : -1) * (4.4 + r() * 1.6))} ${f(step)} 0`;
  return d;
}
/** A bit more than one turn, not quite closing where it began. */
export function ring(cx, cy, rx, ry, seed) {
  const r = rnd(seed), pts = [];
  for (let i = 0; i <= 13; i++) {
    const a = -2.4 + (i / 12) * Math.PI * 2, k = 1 + r() * 0.05 + (i > 11 ? 0.07 : 0);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * (k + r() * 0.05)]);
  }
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f((pts[i][0] + pts[i + 1][0]) / 2)} ${f((pts[i][1] + pts[i + 1][1]) / 2)}`;
  return d;
}

/** Strokes for one mark. rects: line boxes of the marked words, rank 1..4. */
export function strokes(rects, rank, seed) {
  const out = [];
  if (rank >= 4 && rects.length === 1) {
    const b = rects[0];
    out.push({ d: ring(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 + 11, b.h / 2 + 5, seed) });
    return out;
  }
  rects.forEach((b, i) => {
    const y = b.y + b.h + 1;
    if (rank >= 4) out.push({ d: line(b.x, y, b.w, seed + i) }, { d: line(b.x + 3, y + 4, b.w - 6, seed + i + 50) });
    else if (rank === 3) out.push({ d: wave(b.x, y + 2, b.w, seed + i) });
    else if (rank === 2) out.push({ d: line(b.x, y + 1, b.w, seed + i) });
    else out.push({ d: `M${f(b.x)} ${f(y + 1)}h${f(b.w)}`, low: true });
  });
  return out;
}
