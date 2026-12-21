import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../assets/js/engine/index.js';
import { SAMPLES, sampleText } from '../assets/js/samples.js';

// Small seeded generator: a failure can be replayed.
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

test('damaged mail never crashes the parser', async () => {
  const rnd = rng(42);
  const sources = SAMPLES.filter((s) => !s.en.qr).map((s) => sampleText(s, 'en'));
  for (let i = 0; i < 400; i++) {
    let s = sources[Math.floor(rnd() * sources.length)];
    for (let k = 0; k < 6; k++) {
      const a = Math.floor(rnd() * s.length), n = Math.floor(rnd() * 60);
      s = rnd() < 0.5 ? s.slice(0, a) + s.slice(a + n) : s.slice(0, a) + String.fromCharCode(...Array.from({ length: n % 12 }, () => Math.floor(rnd() * 400))) + s.slice(a);
    }
    const r = await analyze(rnd() < 0.5 ? { text: s } : { bytes: new TextEncoder().encode(s), name: 'x.eml' });
    assert.ok(r.error || (r.score >= 0 && r.score <= 99));
    for (const f of r.findings ?? []) for (const a of f.at) if (a.where === 'body' && a.end !== undefined) assert.ok(a.start >= 0 && a.end <= r.body.length && a.start <= a.end, f.id);
  }
});

test('random bytes are just a boring file', async () => {
  const rnd = rng(7);
  for (let i = 0; i < 60; i++) {
    const b = Uint8Array.from({ length: 1 + Math.floor(rnd() * 4000) }, () => Math.floor(rnd() * 256));
    const r = await analyze({ bytes: b, name: ['a.bin', 'a.zip', 'a.docx', 'a.eml', 'a.pdf'][i % 5] });
    assert.ok(r.error || r.kind);
  }
});

test('hostile input can\'t freeze the page', async () => {
  const cases = {
    letters: 'a'.repeat(200_000), spaces: 'hesap ' + ' '.repeat(200_000) + 'kapat', brackets: '<'.repeat(100_000), nested: '<div>'.repeat(40_000) + 'x',
    digits: '5 '.repeat(100_000), dots: 'a.'.repeat(100_000), ats: 'a@'.repeat(100_000), lures: 'hesabınız kapatılacak acil kod gönder '.repeat(5_000),
    headers: 'From: a@b.com\nSubject: x\n' + 'X-A: b\n'.repeat(20_000) + '\nbody', amps: '&amp;'.repeat(40_000), url: 'https://' + 'a-'.repeat(50_000) + '.com', quotes: '>'.repeat(3) + '"'.repeat(150_000),
  };
  for (const [name, text] of Object.entries(cases)) {
    for (const input of [{ text }, { text: `From: a@b.com\nSubject: t\nMIME-Version: 1.0\nContent-Type: text/html\n\n${text}` }]) {
      const t = performance.now();
      await analyze(input);
      const ms = performance.now() - t;
      assert.ok(ms < 2500, `${name} took ${Math.round(ms)} ms`);
    }
  }
});
