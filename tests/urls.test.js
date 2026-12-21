import test from 'node:test';
import assert from 'node:assert/strict';
import { extractUrls, analyzeUrl, refang, defang, labelHost } from '../assets/js/engine/urls.js';

const ids = (u, ctx) => analyzeUrl(u, ctx).flags.map((f) => f.id);

test('finds links in running text', () => {
  const find = (t) => extractUrls(t).map((u) => u.raw);
  assert.deepEqual(find('Bak: https://a.com/x?y=1. Tamam mı?'), ['https://a.com/x?y=1']);
  assert.deepEqual(find('ödeme için hgs-borc.icu adresine gir'), ['hgs-borc.icu']);
  assert.deepEqual(find('(bkz. www.ornek.com.tr/a_(b))'), ['www.ornek.com.tr/a_(b)']);
  assert.deepEqual(find('yarın gel.de konuşuruz, saat 10.30, v1.2.3, ali@ornek.com, dosya.zip'), []);
});

test('unwraps scanners and open redirects', () => {
  const safe = analyzeUrl('https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fevil.top%2Fa&data=05');
  assert.equal(safe.host, 'evil.top');
  assert.equal(safe.chain[0].kind, 'scanner');
  const pp = analyzeUrl('https://urldefense.com/v3/__https://evil.top/a*b__;Kw!!abc!def$');
  assert.equal(pp.host, 'evil.top');
  const g = analyzeUrl('https://www.google.com/url?q=https://evil.top/login&sa=D');
  assert.equal(g.host, 'evil.top');
  assert.ok(g.flags.some((f) => f.id === 'url-redirect'));
});

test('spots address tricks', () => {
  assert.ok(ids('https://www.paypal.com@evil.top/a').includes('url-userinfo'));
  assert.equal(analyzeUrl('https://www.paypal.com@evil.top/a').flags.find((f) => f.id === 'url-userinfo').sev, 'critical');
  assert.ok(ids('http://192.0.2.7/login').includes('url-ip'));
  assert.ok(ids('http://3221225991/').includes('url-ip'), 'decimal IP');
  assert.ok(ids('https://bit.ly/3xYz').includes('url-shortener'));
  assert.ok(ids('https://evil.top/e-devlet.apk').includes('url-apk'));
  assert.ok(ids('javascript:alert(1)//').includes('url-scheme'));
  assert.ok(ids('https://abc.trycloudflare.com/x').includes('url-tunnel'));
  assert.ok(ids('https://microsoft.com\u2215login.evil.top/').includes('url-unicode-slash'));
  assert.ok(ids('https://evil.top/#dmljdGltQGZpcm1hLmNvbQ==').includes('url-victim-email'));
  assert.equal(analyzeUrl('https://evil.top/#dmljdGltQGZpcm1hLmNvbQ==').flags.find((f) => f.id === 'url-victim-email').vars.email, 'victim@firma.com');
});

test('stays quiet on ordinary links', () => {
  for (const u of ['https://www.garantibbva.com.tr/kredi', 'https://github.com/settings/keys', 'https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code=1',
    'https://en.wikipedia.org/wiki/PayPal', 'https://www.hurriyet.com.tr/ekonomi/', 'https://myaccount.google.com/notifications']) {
    assert.deepEqual(ids(u).filter((i) => i !== 'url-brand-path'), [], u);
  }
});

test('defang and refang are opposites', () => {
  for (const u of ['https://evil.top/a?b=c.d', 'http://192.0.2.7:8080/x']) assert.equal(refang(defang(u)), u);
  assert.equal(refang('hxxps://evil[.]top/a'), 'https://evil.top/a');
  assert.equal(defang('https://a.b/c.d'), 'hxxps://a[.]b/c.d');
});

test('reads an address out of link text', () => {
  assert.equal(labelHost('https://login.microsoftonline.com/'), 'login.microsoftonline.com');
  assert.equal(labelHost('Buraya tıkla'), null);
  assert.equal(labelHost('ali@ornek.com'), null);
});
