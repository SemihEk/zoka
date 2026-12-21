import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../assets/js/engine/index.js';
import { SAMPLES, QUIZ, sampleText } from '../assets/js/samples.js';

const run = (text) => analyze({ text });

test('every sample gets the verdict it was written for', async () => {
  for (const lang of ['tr', 'en']) for (const s of SAMPLES) {
    const r = await analyze(s[lang].qr ? { qr: [s[lang].qr] } : { text: sampleText(s, lang) });
    if (s.id === 'gercek') assert.equal(r.level, 'clear', `${lang} ${s.id} ${r.score}`);
    else assert.ok(['scam', 'sus'].includes(r.level), `${lang} ${s.id} ${r.score}`);
  }
});

test('every quiz card has a defensible answer', async () => {
  for (const lang of ['tr', 'en']) for (const q of QUIZ[lang]) {
    const r = await run(q.text);
    if (q.real) assert.equal(r.level, 'clear', q.text);
    else assert.ok(['scam', 'sus'].includes(r.level), q.text);
  }
});

const HONEST = [
  'Dogrulama kodunuz: 482913. Bu kodu kimseyle paylasmayin. B021',
  'Your Google verification code is 482913. Don\'t share it with anyone.',
  'Yurtiçi Kargo: 123456 takip numaralı gönderiniz bugün teslim edilecektir. Takip: https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=123456',
  'Akşam 8de buluşalım mı? Yemekten sonra sinemaya gideriz, biletleri ben aldım.',
  'Anne ben geldim eve, anahtarı komşuya bıraktım. Akşama ekmek alır mısın?',
  'Fatura ektedir, ödeme vadesi 15 Ocak. İyi çalışmalar.',
  'Hey, are we still on for lunch tomorrow? I can pick you up at 12.',
  'Toplantı yarına kaldı, sunumu akşama kadar gönderebilir misin?',
  'Sayın velimiz, veli toplantımız 24 Aralık Perşembe günü saat 18.00’de okulumuzda yapılacaktır.',
  'Kodu review ettim, iki küçük yorum bıraktım. Merge edebilirsin.',
];
test('ordinary messages stay clear', async () => {
  for (const t of HONEST) { const r = await run(t); assert.equal(r.level, 'clear', `${r.score} ${r.findings.map((f) => f.id)} :: ${t}`); }
});

const LURES = [
  ['Sayın müşterimiz, SGK prim borcunuz nedeniyle hesabınıza haciz işlemi başlatılmıştır. Ödeme: https://sgk-borc-odeme.site', 'gov'],
  ['e-Devlet: 2.500 TL bayram ikramiyeniz yatırıldı. Almak için: https://edevlet-ikramiye.top', null],
  ['Merhaba ben Ankara Cumhuriyet Savcılığından arıyorum, adınız bir terör soruşturmasına karıştı. Paranızı güvenli hesaba aktarmanız gerekiyor, kimseye söylemeyin.', 'police'],
  ['Norton: Your subscription has been renewed for $399.99. If you did not authorize this charge call +1 (888) 555-0142 to cancel your order #88213.', null],
  ['I recorded you through your webcam while you visited adult sites. Send $900 in Bitcoin or I will send the video to all your contacts.', 'sextortion'],
  ['Cüzdanınız askıya alındı. Kurtarma kelimelerinizi girerek doğrulayın: https://metamask-dogrula.app', 'crypto'],
  ['Bilgisayarınızda virüs var. AnyDesk indirin ve bize kodu söyleyin, bankanız adına yardımcı olacağız.', null],
  ['IBAN numaramız değişti, bundan sonraki fatura ödemelerini yeni IBAN’a yapmanızı rica ederiz.', 'bec'],
  ['Go to microsoft.com/devicelogin and enter the code FJK2-88PQ to join the meeting.', 'devicecode'],
];
test('classic scams are caught and named', async () => {
  for (const [t, playbook] of LURES) {
    const r = await run(t);
    assert.ok(['scam', 'sus'].includes(r.level), `${r.score} ${r.findings.map((f) => f.id)} :: ${t}`);
    if (playbook) assert.equal(r.playbook?.id, playbook, t);
  }
});

test('marks point at the right words', async () => {
  const text = 'PTT: Kargonuz bekliyor. Adres: https://ptt-kargotakip.top/adres hemen gir';
  const r = await run(text);
  const link = r.findings.find((f) => f.id === 'link-lookalike');
  const { start, end } = link.at[0];
  assert.equal(text.slice(start, end), 'https://ptt-kargotakip.top/adres');
});

test('recognises what was pasted', async () => {
  assert.equal((await run('https://evil.top/a')).kind, 'link');
  assert.equal((await run('hxxps://evil[.]top/a')).kind, 'link');
  assert.equal((await run('merhaba')).kind, 'message');
  assert.equal((await run('   ')).error, 'empty');
  assert.equal((await analyze({ bytes: new Uint8Array([1]), name: 'mail.msg' })).error, 'msg');
  assert.equal((await analyze({ qr: ['WIFI:S:Free Airport;T:nopass;;'] })).findings[0].id, 'qr-wifi');
});

test('live results change the verdict', async () => {
  const text = 'Fotoğrafların hazır: https://foto-albumum.com/a';
  const before = await run(text);
  const after = await analyze({ text }, { live: { domains: new Map([['foto-albumum.com', { domain: 'foto-albumum.com', exists: true, created: '2026-12-18T00:00:00Z', ageDays: 3 }]]) } });
  assert.deepEqual(before.lookups, ['foto-albumum.com']);
  assert.ok(after.score > before.score + 30);
  assert.ok(after.findings.some((f) => f.id === 'domain-young'));
});

test('a site nobody vouches for never gets a clean bill', async () => {
  const trip = (host) => run(`Your trip to Warsaw Central 23.11.2026 at 06:47 Your ticket: https://www.${host}/t/NPVJ6L3P/72950214 Car: 6 Seat: 11`);
  assert.equal((await trip('polishttrainss.com')).level, 'sus');
  assert.equal((await trip('polishtrains.eu')).level, 'clear');
  // Not on the brand list: only the spelling gives it away.
  const other = await trip('nordictrainss.com');
  assert.ok(other.findings.some((f) => f.id === 'link-misspelled' && f.vars.right === 'nordictrains'));
  assert.equal(other.level, 'care');
  const plain = await trip('nordictrains.com');
  assert.equal(plain.level, 'unknown');
  assert.equal(plain.stranger, 'nordictrains.com');
  // Looked up and found to be nobody's.
  const gone = await analyze({ text: plain.body }, { live: { domains: new Map([['nordictrains.com', { exists: false }]]), dkim: [] } });
  assert.equal(gone.level, 'care');
});
