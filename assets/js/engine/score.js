// From findings to one number.
//
// Each finding is treated as independent evidence: a finding with weight 0.32
// leaves 68% of the doubt standing, a second one leaves 68% of that, and so on.
// So the score climbs fast when clues agree and never needs a cap at 100.

import { RULES } from './rules.js';

export const WEIGHT = { critical: 0.58, high: 0.32, medium: 0.14, low: 0.05, info: 0 };

// A few clues are close to proof, a few overlap with others.
const SPECIAL = {
  'otp-request': 0.7, clickfix: 0.66, 'malicious-command': 0.55, sextortion: 0.64, 'fake-police': 0.62, 'seed-phrase': 0.6,
  'link-misspelled': 0.2, 'auth-spf-fail': 0.2, 'credential-request': 0.2, 'url-login-words': 0.03, 'call-number': 0.12, 'generic-greeting': 0.02, 'image-only': 0.1, 'sender-invalid': 0.36,
};

const DISGUISE = new Set(['bidi-text', 'invisible-chars', 'mixed-alphabet', 'fancy-text', 'dotted-words']);

export const LEVELS = [
  { id: 'scam', from: 70 },
  { id: 'sus', from: 40 },
  { id: 'care', from: 15 },
  { id: 'clear', from: 0 },
];

export const severityOf = (f) => f.sev ?? RULES[f.id]?.sev ?? 'info';

export function weightOf(f) {
  const sev = severityOf(f);
  if (sev === 'info') return 0;
  const w = WEIGHT[sev];
  const s = SPECIAL[f.id];
  if (s === undefined) return w;
  // A downgraded finding keeps its smaller weight.
  return sev === RULES[f.id].sev ? s : Math.min(s, w);
}

/**
 * @param findings  all findings
 * @param ctx       { trust: 0..1 multiplier, density: 0..1 for wording clues in long texts, playbook }
 */
export function score(findings, ctx = {}) {
  let doubt = 1;
  const seen = {};
  // Ten links with the same fault are not ten times the evidence.
  // A 15,000-character newsletter contains a bit of everything, so its words count for less,
  // unless they made it into the subject line or are written in disguise.
  const wt = (f) => weightOf(f) * (RULES[f.id].cat === 'text' && !DISGUISE.has(f.id) && !f.at.some((a) => a.where === 'subject') ? ctx.density ?? 1 : 1);
  for (const w of [...findings].map((f) => [f.id, wt(f)]).sort((x, y) => y[1] - x[1])) {
    seen[w[0]] = (seen[w[0]] ?? 0) + 1;
    doubt *= 1 - w[1] / 2 ** (seen[w[0]] - 1);
  }
  if (ctx.playbook) doubt *= 1 - 0.45 * ctx.playbook.confidence;
  const s = Math.max(0, Math.min(99, Math.round(100 * (1 - doubt) * (ctx.trust ?? 1))));
  return { score: s, level: LEVELS.find((l) => s >= l.from).id };
}
