import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHost, orgDomain, findLookalike, officialBrand, punyDecode, skeleton, editDistance, isPrivateIp } from '../assets/js/engine/domain.js';

test('finds the registrable part of a host', () => {
  for (const [host, want] of [
    ['www.garantibbva.com.tr', 'garantibbva.com.tr'], ['a.b.co.uk', 'b.co.uk'], ['x.y.example.com', 'example.com'],
    ['sahte-ptt.web.app', 'sahte-ptt.web.app'], ['login.kit.pages.dev', 'kit.pages.dev'], ['example.com', 'example.com'],
    ['ziraatbank.com.tr.guvenli-giris.site', 'guvenli-giris.site'], ['foo.com.xk', 'foo.com.xk'], ['EXAMPLE.COM.', 'example.com'],
  ]) assert.equal(orgDomain(host), want, host);
  assert.equal(parseHost('192.0.2.1').ip, true);
  assert.equal(parseHost('login.kit.pages.dev').hosting, 'site');
});

test('decodes punycode', () => {
  assert.equal(punyDecode('mnchen-3ya'), 'münchen');
  assert.equal(punyDecode('80ak6aa92e'), 'аррӏе');
  assert.equal(punyDecode('!!!'), null);
});

const LOOK = [
  // host, brand, how
  ['paypa1.com', 'paypal', 'homoglyph'], ['rnicrosoft.com', 'microsoft', 'homoglyph'], ['xn--80ak6aa92e.com', 'apple', 'homoglyph'],
  ['rnicrosoftonline-verify.com', 'microsoft', 'homoglyph'], ['ptt-kargotakip.top', 'ptt', 'combo'], ['pttkargotakip.com', 'ptt', 'combo'],
  ['garantibbva-giris.com', 'garanti', 'combo'], ['turkiye-gov-tr.com', null, null], ['paypal.com.account-review.site', 'paypal', 'subdomain'],
  ['ziraatbank.com.tr.guvenli-giris.site', 'ziraat', 'subdomain'], ['netfiix.com', 'netflix', null], ['microsft.com', 'microsoft', 'typo'],
  ['yurticikargo-teslimat.online', 'yurtici', 'combo'], ['instagram-destek.com', 'instagram', 'combo'],
];
test('recognises dressed-up domains', () => {
  for (const [host, brand, how] of LOOK) {
    const l = findLookalike(host);
    assert.ok(l, `${host} should be flagged`);
    if (brand) assert.equal(l.brand.id, brand, host);
    if (how) assert.equal(l.how, how, host);
  }
});

test('leaves honest domains alone', () => {
  for (const host of [
    'paypal.com', 'www.turkiye.gov.tr', 'login.microsoftonline.com', 'github.com', 'pages.github.com', 'yurticikargo.com',
    'office365.github.io', 'garanti.com', 'cloudflare.com', 'pcloud.com', 'applebees.com', 'snapple.com', 'pineapple.co', 'metro.istanbul',
    'gmail.com', 'google.de', 'amazon.com.tr', 'jira.company.com', 'kargom.net', 'bimeks.com.tr', 'outlook.4team.biz', 'example.com',
  ]) {
    const l = findLookalike(host);
    assert.ok(!l || host === 'office365.github.io', `${host} → ${l?.how} ${l?.brand?.id}`);
  }
});

test('knows who owns an official address', () => {
  assert.equal(officialBrand('www.garantibbva.com.tr').id, 'garanti');
  assert.equal(officialBrand('garantibbva.com.tr.evil.top'), null);
  assert.equal(officialBrand('notpaypal.com'), null);
});

test('small helpers', () => {
  assert.equal(skeleton('PayPa1'), skeleton('paypal'));
  assert.equal(editDistance('netflix', 'netlfix'), 1);
  assert.equal(editDistance('abc', 'abcdef'), 3);
  assert.ok(isPrivateIp('172.20.1.1') && isPrivateIp('100.64.0.1') && !isPrivateIp('172.32.0.1'));
});
