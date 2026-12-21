# Zoka

**Is this message a scam?** Paste a suspicious email, text, link or QR code. Zoka reads it line by line and marks the tricks in red pen.

**Try it: [zoka.semihekici.com](https://zoka.semihekici.com/)**

![Zoka marking a fake Microsoft email](docs/zoka.png)

*Zoka* is Turkish for a fishing lure. "Zokayı yutmak", to swallow the lure, means to get duped. [Türkçe anlatım aşağıda.](#türkçe)

## What it does

- **Marks the message itself.** Every finding points at the exact words, with a plain explanation in Turkish or English.
- **Compares what it says with what it is.** The address written on a link and the one it opens, the sender's name and real address, a file's name and its real type.
- **Spots look-alike domains**: `paypa1.com`, `rnicrosoft.com`, Cyrillic letters, `bank.com.login.site`, typos, brand names with extra words.
- **Says when it can't tell.** A text that links to a site Zoka doesn't know gets "can't tell", not a clean bill, and a one-click domain lookup.
- **Reads raw emails**: route, SPF, DKIM and DMARC results. It also verifies DKIM signatures itself (RSA and Ed25519) and ignores "passed" headers planted by the sender.
- **Looks inside attachments without running them**: double extensions, macros, archives, HTML login pages, scripts in SVG, PDF actions.
- **Helps a security team**: MITRE ATT&CK techniques and defanged indicators as CSV, JSON or Markdown.
- **Quiz and share card**, because the best filter is a person who has seen the trick before.

## Privacy

The message never leaves the browser. There is no server, account, analytics or AI service. If you press **Check the domains**, only the listed domain names are sent to Cloudflare or Google DNS and to RDAP registries, to find out for example that a "bank" was registered three days ago.

## How well does it work?

Measured once, on mail I had not looked at while writing the rules:

| Set | Mails | "Suspicious" or worse | "Caution" or worse |
|---|---:|---:|---:|
| Phishing and spam ([phishing_pot](https://github.com/rf-peixoto/phishing_pot) sample) | 550 | 63.1% caught | 78.9% caught |
| Ordinary mail ([SpamAssassin](https://spamassassin.apache.org/old/publiccorpus/) easy_ham) | 2,500 | 0.8% false alarms | 5.0% false alarms |

Read these with care. The phishing set also holds ordinary spam in many languages. The ordinary mail is from 2002, before SPF and DKIM. On harder mail such as newsletters (250 mails, used for tuning) false alarms rise to about 10%. No false alarm came up in 4,827 English and 2,215 Turkish everyday texts, but those were also used for tuning.

It misses some scams. **"No red flags" does not mean safe.**

Try your own folder with `node scripts/benchmark.js <folder>`.

## Run it

Needs Node 22 or newer. There is nothing to install.

```bash
npm start     # http://localhost:4173
npm test      # unit, fuzz and hostile-input tests
```

It is plain HTML, CSS and JavaScript modules with no build step. The engine in `assets/js/engine` never touches the page, so it also runs in Node.

## Limits

- It doesn't open links, so it can't judge the page behind them.
- It can't read text inside pictures, only QR codes.
- The sender's name on a text message can't be verified by anyone who only has the text.
- Outlook `.msg` files aren't supported. Save as `.eml`.

## Türkçe

Zoka, şüpheli e-posta, SMS, link ve QR kodlarını inceleyen, tarayıcıda çalışan bir araç. Mesajı yapıştırıyorsun, içindeki numaraları kırmızı kalemle çizip neden şüpheli olduğunu anlatıyor.

- Linkte yazan adresle açılan adresi, gönderen adıyla gerçek adresi yan yana koyar.
- PTT, e-Devlet, HGS ve bankalar dahil Türkiye'de sık taklit edilen kurumları tanır.
- Tanımadığı bir siteye giden kısa mesaja "temiz" demez, "emin değilim" der ve alan adını sorgulamanı önerir.
- E-postanın tam kaynağını verirsen SPF, DKIM ve DMARC sonuçlarına ve izlediği yola bakar.
- Ekleri çalıştırmadan inceler, göstergeleri güvenlik ekibi için dışa aktarır.
- Mesajın tarayıcından çıkmaz. Canlı kontrole basarsan yalnızca alan adları sorulur.

Kaçırdığı mesajlar var; ölçümler yukarıdaki tabloda. Sonuç temiz çıksa bile beklemediğin mesajdaki linki kullanma, siteyi kendin aç.

Nasıl çalıştığının ayrıntısı: [docs/NASIL-CALISIR.md](docs/NASIL-CALISIR.md)

## Credits

[jsQR](https://github.com/cozmo/jsQR) (Apache-2.0) reads QR codes. Fonts: Funnel Display, Funnel Sans, DM Mono and Shantell Sans (SIL OFL). The lures are cut from [a photograph by George Chernilevsky](https://commons.wikimedia.org/wiki/File:Spoon-bait_2008_G1.jpg) (public domain). Turkish texts for testing: [TurkishSMS Collection](https://github.com/onrkrsy/TurkishSMS-Collection), Karasoy & Ballı 2021. English texts: UCI SMS Spam Collection. No dataset is included here. All example messages are invented; brand names appear only to recognise imitations.

MIT licensed.
