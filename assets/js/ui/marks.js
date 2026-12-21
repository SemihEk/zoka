// Turns findings into numbered marks: findings about the same words share one
// number, and numbers follow reading order.
import { rankOf } from '../engine/index.js';

const PLACE = { 'from-name': 0, 'from-addr': 1, 'reply-to': 2, subject: 3, body: 4, file: 5 };

export function groupMarks(r) {
  const groups = [];
  for (const f of r.findings) {
    const rank = rankOf(f);
    if (rank <= 0) continue;
    for (const a of f.at) {
      if (!(a.where in PLACE)) continue;
      const start = a.start ?? 0, end = a.end ?? Infinity;
      const same = groups.find((g) => g.where === a.where && g.index === a.index && Math.min(g.end, end) - Math.max(g.start, start) > 0);
      if (same) {
        if (!same.findings.includes(f)) same.findings.push(f);
        // The stronger finding came first; keep its extent.
      } else groups.push({ where: a.where, index: a.index, start, end, rank, findings: [f] });
    }
  }
  groups.sort((a, b) => PLACE[a.where] - PLACE[b.where] || (a.index ?? 0) - (b.index ?? 0) || a.start - b.start);
  groups.forEach((g, i) => { g.no = i + 1; });
  return groups;
}
export const numberOf = (groups, f) => groups.find((g) => g.findings.includes(f))?.no ?? null;
