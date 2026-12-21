import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEmail, strToBin, decodeWords, parseAddresses, findRawStart, parseForwarded, bytesToBin } from '../assets/js/engine/mime.js';
import { readHtml } from '../assets/js/engine/html.js';
import { parseReceived, route, entryHop, authentication, parseAuth } from '../assets/js/engine/headers.js';
import { verifyDkim } from '../assets/js/engine/dkim.js';

const mail = (s) => parseEmail(strToBin(s), { pasted: true });

test('decodes headers and transfer encodings', () => {
  assert.equal(decodeWords('=?UTF-8?B?xZ5pZnJlbml6?= =?UTF-8?Q?_s=C3=BCresi?='), 'Şifreniz süresi');
  assert.equal(decodeWords('=?iso-8859-9?Q?=DEifre?='), 'Şifre');
  const m = mail('From: a@b.com\nSubject: x\nMIME-Version: 1.0\nContent-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: quoted-printable\n\nMerhaba d=C3=BCnya =\ndevam');
  assert.equal(m.text.trim(), 'Merhaba dünya devam');
});

test('parses addresses, including broken ones', () => {
  assert.deepEqual(parseAddresses('"Aydın, Elif" <elif@example.com>, b@example.org').map((a) => a.address), ['elif@example.com', 'b@example.org']);
  assert.equal(mail('From: Microsoft account team ,_<x@evil.top>\nSubject: a\n\nb').from[0].address, 'x@evil.top');
});

test('walks nested multiparts and keeps attachments', () => {
  const m = mail(['From: a@b.com', 'Subject: x', 'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary=out', '', '--out', 'Content-Type: multipart/alternative; boundary="in"', '',
    '--in', 'Content-Type: text/plain', '', 'düz', '--in', 'Content-Type: text/html', '', '<p>html</p>', '--in--', '--out',
    'Content-Type: application/pdf; name="=?UTF-8?Q?=C3=B6deme.pdf?="', 'Content-Disposition: attachment', 'Content-Transfer-Encoding: base64', '', 'JVBERi0xLjQK', '--out--'].join('\n'));
  assert.equal(m.text.trim(), 'düz');
  assert.match(m.html, /<p>html/);
  assert.equal(m.attachments[0].name, 'ödeme.pdf');
  assert.equal(bytesToBin(m.attachments[0].bytes).slice(0, 5), '%PDF-');
});

test('knows a raw mail when it sees one', () => {
  assert.ok(findRawStart('Received: from a by b; x\nFrom: a@b.com\nSubject: hi\n\nbody'));
  assert.ok(!findRawStart('From: here to eternity\nis a film'));
  const f = parseForwarded('---------- Forwarded message ---------\nFrom: PayPal <a@evil.top>\nDate: Mon\nSubject: Hi\nTo: me@x.com\n\nBody here');
  assert.equal(f.from[0].address, 'a@evil.top');
  const t = parseForwarded('Kimden: Garanti <a@evil.top>\nGönderildi: 1 Ocak\nKime: ben@x.com\nKonu: Selam\n\nGövde burada');
  assert.equal(t.subject, 'Selam');
});

test('reads HTML the way a person sees it', () => {
  const h = readHtml('<style>p{}</style><p>Merhaba <b>Elif</b></p><p style="display:none">gizli</p><a href="https://evil.top">https://banka.com</a><img src="https://t.co/x" width=1 height=1><script>alert(1)</script>');
  assert.match(h.text, /Merhaba Elif/);
  assert.ok(!h.text.includes('gizli') && !h.text.includes('alert'));
  assert.deepEqual(h.hidden, ['gizli']);
  assert.equal(h.links[0].label, 'https://banka.com');
  assert.equal(h.text.slice(h.links[0].start, h.links[0].end), 'https://banka.com');
  assert.ok(h.images[0].tracking);
});

test('reads the route in the right order', () => {
  const r = parseReceived('from mail.example.net (unknown [198.51.100.7]) by mx.example.com (Postfix) with ESMTPS id 1; Mon, 21 Dec 2026 07:42:11 +0000 (UTC)');
  assert.equal(r.ip, '198.51.100.7'); assert.equal(r.by, 'mx.example.com'); assert.equal(r.tls, true);
  const hops = route(mail('Received: from b by c; Mon, 21 Dec 2026 07:42:11 +0000\nReceived: from a by b; Mon, 21 Dec 2026 07:42:01 +0000\nFrom: a@b.com\nSubject: x\n\ny'));
  assert.deepEqual(hops.map((h) => h.helo), ['a', 'b']);
  assert.equal(hops[1].delay, 10);
});

test('finds the server that really sent it', () => {
  const m = mail(['Received: from mx.example.com (mx.example.com [192.0.2.25]) by store.example.com with ESMTPS; Mon, 21 Dec 2026 07:42:19 +0000',
    'Received: from evil.top (unknown [198.51.100.9]) by mx.example.com with ESMTP; Mon, 21 Dec 2026 07:42:11 +0000',
    'Received: from bank.com (bank.com [203.0.113.5]) by evil.top; Mon, 21 Dec 2026 07:42:01 +0000', 'From: a@b.com', 'Subject: x', '', 'y'].join('\n'));
  assert.equal(entryHop(route(m), 'mx.example.com').ip, '198.51.100.9');
  assert.equal(entryHop(route(m), null).ip, '198.51.100.9');
});

test('trusts only results written by the receiving server', () => {
  const p = parseAuth('mx.example.com; spf=fail smtp.mailfrom=a@x.com; dkim=pass header.d=x.com; dmarc=fail (p=REJECT) header.from=x.com');
  assert.equal(p.spf.result, 'fail'); assert.equal(p.dkim[0].domain, 'x.com'); assert.equal(p.dmarc.policy, 'reject');
  const planted = mail(['Received: from evil.top (evil.top [198.51.100.9]) by mx.example.com; Mon, 21 Dec 2026 07:42:11 +0000',
    'Authentication-Results: totally-real.server; dmarc=pass; spf=pass; dkim=pass', 'From: PayPal <service@paypal.com>', 'Subject: x', '', 'y'].join('\n'));
  const a = authentication(planted);
  assert.equal(a.foreign, true);
  assert.equal(a.dmarc, null);
});

// RFC 8463, appendix A.3: one message signed twice, with Ed25519 and with RSA.
const RFC8463 = `DKIM-Signature: v=1; a=ed25519-sha256; c=relaxed/relaxed;
 d=football.example.com; i=@football.example.com;
 q=dns/txt; s=brisbane; t=1528637909; h=from : to :
 subject : date : message-id : from : subject : date;
 bh=2jUSOH9NhtVGCQWNr9BrIAPreKQjO6Sn7XIkfJVOzv8=;
 b=/gCrinpcQOoIfuHNQIbq4pgh9kyIK3AQUdt9OdqQehSwhEIug4D11Bus
 Fa3bT3FY5OsU7ZbnKELq+eXdp1Q1Dw==
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed;
 d=football.example.com; i=@football.example.com;
 q=dns/txt; s=test; t=1528637909; h=from : to : subject :
 date : message-id : from : subject : date;
 bh=2jUSOH9NhtVGCQWNr9BrIAPreKQjO6Sn7XIkfJVOzv8=;
 b=F45dVWDfMbQDGHJFlXUNB2HKfbCeLRyhDXgFpEL8GwpsRe0IeIixNTe3
 DhCVlUrSjV4BwcVcOF6+FF3Zo9Rpo1tFOeS9mPYQTnGdaSGsgeefOsk2Jz
 dA+L10TeYt9BgDfQNZtKdN1WO//KgIqXP7OdEFE4LjFYNcUxZQ4FADY+8=
From: Joe SixPack <joe@football.example.com>
To: Suzie Q <suzie@shopping.example.net>
Subject: Is dinner ready?
Date: Fri, 11 Jul 2003 21:00:37 -0700 (PDT)
Message-ID: <20030712040037.46341.5F8J@football.example.com>

Hi.

We lost the game.  Are you hungry yet?

Joe.
`;
const KEYS = {
  'brisbane._domainkey.football.example.com': 'v=DKIM1; k=ed25519; p=11qYAYKxCrfVS/7TyWQHOg7hcvPapiMlrwIaaPcHURo=',
  'test._domainkey.football.example.com': 'v=DKIM1; k=rsa; p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDkHlOQoBTzWRiGs5V6NpP3idY6Wk08a5qhdR6wy5bdOKb2jLQiY/J16JYi0Qvx/byYzCNb3W91y3FutACDfzwQ/BC/e/8uBsCR+yz1Lxj+PL6lHvqMKrM3rG4hstT5QjvHO9PzoxZyVYLzBfO2EeC3Ip3G+2kryOTIKT+l/K4w3QIDAQAB',
};
const lookup = async (n) => KEYS[n] ?? null;

test('verifies the DKIM signatures of RFC 8463', async () => {
  const res = await verifyDkim(mail(RFC8463), lookup);
  assert.deepEqual(res.map((r) => [r.algo, r.body, r.signature]), [['ed25519-sha256', true, 'valid'], ['rsa-sha256', true, 'valid']]);
  assert.equal(res[1].bits, 1024);
});

test('notices when a signed mail was changed', async () => {
  const body = await verifyDkim(mail(RFC8463.replace('We lost', 'We won')), lookup);
  assert.deepEqual(body.map((r) => [r.body, r.signature]), [[false, 'invalid'], [false, 'invalid']]);
  const subject = await verifyDkim(mail(RFC8463.replace('Is dinner ready?', 'Send money')), lookup);
  assert.deepEqual(subject.map((r) => [r.body, r.signature]), [[true, 'invalid'], [true, 'invalid']]);
  assert.equal((await verifyDkim(mail(RFC8463), async () => null))[0].signature, 'nokey');
});
