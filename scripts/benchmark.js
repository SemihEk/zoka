// Measure the engine on your own folder of .eml files:
//   node scripts/benchmark.js path/to/folder
// Prints how many land in each level. Nothing is uploaded or executed.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { analyze } from '../assets/js/engine/index.js';

const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/benchmark.js <folder of mails>'); process.exit(1); }
const n = { scam: 0, sus: 0, care: 0, unknown: 0, clear: 0, unreadable: 0 };
for (const name of (await readdir(dir)).filter((f) => !/^(\.|cmds$)/.test(f)).sort()) {
  let bytes = await readFile(path.join(dir, name)).catch(() => null);
  if (!bytes) continue;
  // The phishing_pot corpus hides recipients as "phishing@pot". That is not a
  // valid address and could give the answer away, so make it an ordinary one.
  bytes = new Uint8Array(Buffer.from(bytes.toString('latin1').replaceAll('phishing@pot', 'reader@example.com'), 'latin1'));
  const r = await analyze({ bytes, name: 'mail.eml', type: 'message/rfc822' });
  n[r.error ? 'unreadable' : r.level]++;
}
const all = Object.values(n).reduce((a, b) => a + b, 0), pct = (x) => `${((100 * x) / all).toFixed(1)}%`;
console.log({ mails: all, ...n, 'suspicious or worse': pct(n.scam + n.sus), 'caution or worse': pct(n.scam + n.sus + n.care) });
