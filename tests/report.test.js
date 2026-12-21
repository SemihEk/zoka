import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../assets/js/engine/index.js';
import { RULES, SEV, ATTACK, explain, attackUrl } from '../assets/js/engine/rules.js';
import { PLAYBOOKS } from '../assets/js/engine/playbooks.js';
import { iocCsv, iocText, iocJson } from '../assets/js/engine/ioc.js';
import { markdown, summary, techniques } from '../assets/js/engine/summary.js';
import { SAMPLES, sampleText } from '../assets/js/samples.js';

test('every rule is explained in both languages', () => {
  for (const [id, r] of Object.entries(RULES)) {
    assert.ok(SEV.includes(r.sev), id);
    for (const t of r.attack) assert.ok(ATTACK[t], `${id}: ${t} has no name`);
    for (const lang of ['tr', 'en']) assert.equal(r[lang].length, 2, `${id} ${lang}`);
    const vars = (l) => [...new Set(r[l].join(' ').match(/\{\w+\}/g) ?? [])].sort().join();
    assert.equal(vars('tr'), vars('en'), `${id} uses different variables per language`);
  }
  for (const p of PLAYBOOKS) for (const lang of ['tr', 'en']) assert.ok(p[lang].noun && p[lang].title && p[lang].how && p[lang].act.length, p.id);
  assert.equal(attackUrl('T1566.002'), 'https://attack.mitre.org/techniques/T1566/002/');
});

test('no finding is shown with a hole in it', async () => {
  for (const lang of ['tr', 'en']) for (const s of SAMPLES) {
    const r = await analyze(s[lang].qr ? { qr: [s[lang].qr] } : { text: sampleText(s, lang) });
    for (const f of r.findings) {
      const e = explain(f, lang);
      assert.ok(!/undefined|\{\w+\}|\[object/.test(e.title + e.text), `${s.id} ${f.id}: ${e.title} ${e.text}`);
    }
    assert.ok(summary(r, lang).length > 10);
    assert.ok(markdown(r, lang).includes(String(r.score)));
    assert.doesNotThrow(() => JSON.parse(iocJson(r)));
    assert.ok(Array.isArray(techniques(r)));
  }
});

test('indicators are safe to paste', async () => {
  const r = await analyze({ text: sampleText(SAMPLES.find((s) => s.id === 'microsoft'), 'en') });
  const out = iocText(r.iocs);
  assert.ok(out.includes('rnicrosoftonline-verify[.]com'));
  assert.ok(!/https?:\/\//.test(out), 'links are defanged');
  assert.ok(!out.includes('gmail.com\n'), 'nobody should block gmail.com');
  assert.ok(!r.iocs.some((i) => i.value.includes('login.microsoftonline.com')), 'the genuine address is not an indicator');
});

test('spreadsheet cells can\'t start a formula', () => {
  const csv = iocCsv([{ type: 'url', value: '=HYPERLINK("http://x")', note: '+1' }, { type: 'x', value: '@SUM(1)', note: '-1' }]);
  for (const line of csv.split('\n').slice(1)) for (const cell of line.split(',')) assert.ok(!/^"?[=+@-]/.test(cell), cell);
});
