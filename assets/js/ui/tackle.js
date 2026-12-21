// The lures. Each is cut from a public-domain photograph; the numbers are
// pixels in its file: the ring the line is tied to, where the hook goes through
// the paper, and how high its point stands.
import { h } from './dom.js';

export const LURES = {
  mavi: { w: 323, h: 1143, eye: 127, hx: 134, hy: 1135, tip: 1004 },
  yesil: { w: 244, h: 996, eye: 143, hx: 67, hy: 976, tip: 863 },
  bakir: { w: 199, h: 904, eye: 117, hx: 61, hy: 876, tip: 783 },
  dalgali: { w: 256, h: 916, eye: 152, hx: 65, hy: 894, tip: 795 },
  gri: { w: 287, h: 993, eye: 145, hx: 84, hy: 984, tip: 884 },
  balik: { w: 215, h: 1039, eye: 96, hx: 76, hy: 1031, tip: 941 },
  pullu: { w: 214, h: 879, eye: 93, hx: 78, hy: 871, tip: 790 },
  gumus: { w: 292, h: 848, eye: 190, hx: 148, hy: 826, tip: 725 },
};
const BY_SAMPLE = { kargo: 'mavi', microsoft: 'yesil', mudur: 'bakir', kod: 'dalgali', captcha: 'gri', fatura: 'balik', qr: 'pullu' };
export const lureFor = (sample) => (sample === 'gercek' ? null : BY_SAMPLE[sample] ?? 'gumus');
export const lureSrc = (name) => new URL(`../../lures/${name}.webp`, import.meta.url).href;

/** How far under the paper's edge the hook goes in, in file pixels. */
export const bite = (l) => Math.round((l.hy - l.tip) * 0.45);

export function tackle(name, up) {
  const l = LURES[name], b = bite(l), edge = l.hy - b;
  const v = { '--w': l.w, '--h': l.h, '--eye': l.eye, '--hx': l.hx, '--hy': l.hy, '--bite': b };
  // The part of the bend behind the paper is cut away; the point shows again above the edge.
  const pct = (n, all) => `${((n / all) * 100).toFixed(2)}%`;
  const clip = `polygon(0 0, 100% 0, 100% 100%, ${pct(l.hx, l.w)} 100%, ${pct(l.hx, l.w)} ${pct(edge, l.h)}, 0 ${pct(edge, l.h)})`;
  return h('div', { class: `tackle${up ? ' up' : ''}`, 'aria-hidden': 'true', style: v },
    h('i', { class: 'nylon' }), up ? null : h('i', { class: 'hole' }),
    h('span', null, h('img', { src: lureSrc(name), alt: '', width: l.w, height: l.h, style: up ? null : { 'clip-path': clip } })));
}
