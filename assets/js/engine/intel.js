// Optional live checks. Only domain names leave the browser: DNS questions go to
// Cloudflare (Google as backup) and registration dates come from RDAP, the
// public successor of WHOIS. The message itself is never sent anywhere.

const cache = new Map();
const once = (key, fn) => { if (!cache.has(key)) cache.set(key, fn().catch((e) => ({ error: String(e?.message ?? e) }))); return cache.get(key); };

const TYPES = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28 };

async function ask(url, ms = 6000) {
  const res = await fetch(url, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(ms), referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

export function dns(name, type) {
  return once(`${type} ${name}`, async () => {
    const q = `name=${encodeURIComponent(name)}&type=${type}`;
    let j;
    try { j = await ask(`https://cloudflare-dns.com/dns-query?${q}`); } catch { j = await ask(`https://dns.google/resolve?${q}`); }
    return { status: j.Status, answers: (j.Answer ?? []).filter((a) => a.type === TYPES[type]).map((a) => a.data) };
  });
}

/** TXT data arrives as quoted chunks: "v=DKIM1; k=rsa; " "p=MIIB..." */
const unquote = (d) => (/^"/.test(d) ? [...d.matchAll(/"((?:\\.|[^"\\])*)"/g)].map((m) => m[1].replace(/\\(.)/g, '$1')).join('') : d);

export async function txt(name) {
  const r = await dns(name, 'TXT');
  return (r.answers ?? []).map(unquote);
}
export const dkimKey = async (name) => (await txt(name)).find((t) => /(^|;)\s*p=/.test(t)) ?? null;

export function registration(domain) {
  return once('rdap ' + domain, async () => {
    const j = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, { headers: { accept: 'application/rdap+json' }, signal: AbortSignal.timeout(9000), referrerPolicy: 'no-referrer', credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))));
    const ev = (a) => (j.events ?? []).find((e) => e.eventAction === a)?.eventDate ?? null;
    const created = ev('registration');
    const t = created ? Date.parse(created) : NaN;
    const reg = (j.entities ?? []).find((e) => (e.roles ?? []).includes('registrar'));
    const fn = reg?.vcardArray?.[1]?.find((x) => x[0] === 'fn')?.[3] ?? null;
    return { created, ageDays: Number.isFinite(t) ? Math.floor((Date.now() - t) / 864e5) : null, registrar: fn };
  });
}

export async function lookupDomain(domain, { mail = false } = {}) {
  const [a, ns, reg, mx, dmarcTxt, spfTxt] = await Promise.all([
    dns(domain, 'A'), dns(domain, 'NS'), registration(domain),
    mail ? dns(domain, 'MX') : null, mail ? txt(`_dmarc.${domain}`).catch(() => []) : null, mail ? txt(domain).catch(() => []) : null,
  ]);
  const ok = (r) => r && !r.error;
  const exists = ok(a) || ok(ns) ? !(a.status === 3 && ns.status === 3) : null;
  const dmarc = dmarcTxt?.find((t) => /^v=dmarc1/i.test(t)) ?? null;
  const spf = spfTxt?.find((t) => /^v=spf1/i.test(t)) ?? null;
  return {
    domain, exists,
    created: reg?.created ?? null, ageDays: reg?.ageDays ?? null, registrar: reg?.registrar ?? null,
    mx: mail && ok(mx) ? mx.answers.filter((x) => !/^\d+\s+\.$/.test(x)).length > 0 : null,
    dmarc: mail ? (dmarc ? { policy: /\bp=(\w+)/i.exec(dmarc)?.[1]?.toLowerCase() ?? 'none' } : { policy: null }) : null,
    spf: spf ? /([-~?+])all\b/.exec(spf)?.[1] ?? '?' : null,
    failed: !ok(a) && !ok(ns) && !reg?.created,
  };
}
