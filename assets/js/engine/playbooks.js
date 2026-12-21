// Single clues are weak. Together they usually tell a familiar story, and once
// you know the story you know what the scammer wants next.
//
// test(s) returns a confidence between 0 and 1. `s` answers has(id), any(...ids),
// count(...ids), kinds (what kind of brand is claimed), badLink (some fault) and
// strongLink (a serious one).

export const PLAYBOOKS = [
  { id: 'clickfix', test: (s) => (s.any('clickfix', 'malicious-command') ? 0.95 : 0),
    en: { noun: 'a fake check that installs malware', title: 'Fake CAPTCHA that installs malware',
      how: 'The page claims to check that you\'re human, then has you paste a command into Windows. That command quietly downloads a program that steals saved passwords.',
      act: ['Close the page. No real check ever asks you to press Win+R.', 'Already ran it? Disconnect from the internet, change your passwords from another device, and have the computer checked.'] },
    tr: { noun: 'zararlı yazılım kurduran sahte bir doğrulama', title: 'Zararlı yazılım kurduran sahte doğrulama',
      how: 'Sayfa robot olmadığını kanıtlamanı istiyor, sonra Windows\'a bir komut yapıştırtıyor. O komut arka planda kayıtlı şifreleri çalan bir program indiriyor.',
      act: ['Sayfayı kapat. Hiçbir gerçek kontrol Win+R\'a bastırmaz.', 'Çalıştırdıysan interneti kes, şifrelerini başka bir cihazdan değiştir, bilgisayarı kontrol ettir.'] } },

  { id: 'otp', test: (s) => (s.has('otp-request') ? 0.95 : 0),
    en: { noun: 'an attempt to take over your account', title: 'Account takeover with a verification code',
      how: 'Someone typed your number into WhatsApp, Instagram or your bank and needs the code you just received. The “sent by mistake” story is the whole trick.',
      act: ['Don\'t share the code, even if a friend\'s account asks. That account may already be stolen.', 'Call the person and ask.', 'Shared it already? Log back in on your own phone and turn on two-step verification.'] },
    tr: { noun: 'hesabını ele geçirme girişimi', title: 'Doğrulama koduyla hesap çalma',
      how: 'Biri numaranı WhatsApp\'a, Instagram\'a ya da bankana girmiş, sana gelen koda ihtiyacı var. “Yanlışlıkla gönderdim” hikâyesi tuzağın kendisi.',
      act: ['Kodu paylaşma, arkadaşının hesabından gelse bile. O hesap çoktan çalınmış olabilir.', 'Kişiyi telefonla arayıp sor.', 'Verdiysen kendi telefonundan yeniden giriş yap, iki adımlı doğrulamayı aç.'] } },

  { id: 'police', test: (s) => (s.has('fake-police') ? 0.92 : 0),
    en: { noun: 'a fake police or prosecutor scam', title: 'Fake police or prosecutor',
      how: 'You\'re told your name came up in an investigation and your money must be moved to a “safe account” or handed to an officer. The caller keeps you on the line so you can\'t think or ask anyone.',
      act: ['Hang up. Call 112 yourself, from your own phone.', 'If you sent money, call your bank right now and go to the nearest police station.'] },
    tr: { noun: 'sahte polis ya da savcı dolandırıcılığı', title: 'Sahte polis ya da savcı',
      how: 'Adının bir soruşturmaya karıştığını, paranı “güvenli hesaba” aktarman ya da bir görevliye teslim etmen gerektiğini söylüyorlar. Düşünmeyesin, kimseye soramayasın diye seni hatta tutuyorlar.',
      act: ['Telefonu kapat, 112\'yi kendin ara.', 'Para gönderdiysen hemen bankanı ara, sonra en yakın karakola git.'] } },

  { id: 'sextortion', test: (s) => (s.has('sextortion') ? 0.95 : 0),
    en: { noun: 'a blackmail bluff', title: 'Blackmail bluff',
      how: 'This text is mailed to millions of addresses, sometimes with an old leaked password added to look convincing. In almost every case there is no recording.',
      act: ['Don\'t pay and don\'t answer.', 'If it quotes a password you still use, change it everywhere.'] },
    tr: { noun: 'blöften ibaret bir şantaj mesajı', title: 'Blöf şantajı',
      how: 'Bu metin milyonlarca adrese gönderiliyor, inandırıcı olsun diye bazen eski bir sızıntıdan alınmış bir şifre de ekleniyor. Neredeyse hiçbirinde gerçek bir kayıt yok.',
      act: ['Ödeme yapma, cevap verme.', 'Yazdıkları şifreyi hâlâ kullanıyorsan her yerde değiştir.'] } },

  { id: 'devicecode', test: (s) => (s.has('device-code') ? 0.85 : 0),
    en: { noun: 'device code phishing', title: 'Device code phishing',
      how: 'The login page is genuine, the code isn\'t yours. Type it in and the attacker\'s computer is signed in as you, without ever needing your password.',
      act: ['Never enter a code someone sent you.', 'Already did? Sign out of all devices and tell your IT team.'] },
    tr: { noun: 'cihaz kodu oltalaması', title: 'Cihaz kodu oltalaması',
      how: 'Giriş sayfası gerçek ama kod sana ait değil. Girdiğin an saldırganın bilgisayarı, şifreni hiç bilmeden senin hesabınla açılıyor.',
      act: ['Başkasının gönderdiği hiçbir kodu girme.', 'Girdiysen tüm cihazlardan çıkış yap, bilgi işlem ekibine haber ver.'] } },

  { id: 'crypto', test: (s) => (s.has('seed-phrase') ? 0.92 : s.has('wallet-connect') && (s.link || s.kind === 'email') ? 0.85 : s.kinds.has('crypto') && s.badLink ? 0.85 : 0),
    en: { noun: 'a crypto wallet theft attempt', title: 'Crypto wallet theft',
      how: 'Connecting your wallet or typing your recovery words hands over everything in it. There\'s no bank to call and no way to reverse it.',
      act: ['Only type recovery words when you restore your own wallet on your own device.', 'Connected already? Move what\'s left to a brand new wallet.'] },
    tr: { noun: 'kripto cüzdanını boşaltma girişimi', title: 'Kripto cüzdan hırsızlığı',
      how: 'Cüzdanını bağlamak ya da kurtarma kelimelerini yazmak, içindeki her şeyi vermek demek. Arayacak bir banka yok, geri alma şansı da yok.',
      act: ['Kurtarma kelimelerini sadece kendi cihazında, kendi cüzdanını geri yüklerken yaz.', 'Bağladıysan kalanı hemen yepyeni bir cüzdana taşı.'] } },

  { id: 'malware', test: (s) => (s.any('url-apk') ? 0.9 : s.any('att-executable', 'att-double-ext', 'att-rtlo', 'att-lnk', 'att-archive-danger', 'att-template', 'att-svg-script', 'att-html-smuggling') || s.strong('url-dangerous-file') ? 0.9 : s.has('app-install') && s.badLink ? 0.85 : s.any('att-macro', 'att-onenote', 'att-disk-image') ? 0.7 : 0),
    en: { noun: 'malware delivery', title: 'Malware delivery',
      how: 'The file runs a program. Most of these steal saved passwords, browser sessions and SMS codes within minutes.',
      act: ['Don\'t open the file or install the app.', 'Already opened it? Disconnect from the internet and change your passwords from another device.'] },
    tr: { noun: 'zararlı yazılım gönderimi', title: 'Zararlı yazılım gönderimi',
      how: 'Dosya bir program çalıştırıyor. Çoğu, kayıtlı şifreleri, tarayıcı oturumlarını ve SMS kodlarını dakikalar içinde çalıyor.',
      act: ['Dosyayı açma, uygulamayı kurma.', 'Açtıysan interneti kes, şifrelerini başka bir cihazdan değiştir.'] } },

  { id: 'bec', test: (s) => (s.any('gift-cards', 'bank-change') || (s.has('bec-request') && (s.freemail || s.has('reply-to-mismatch') || s.kind !== 'email')) ? 0.88 : s.has('bec-request') ? 0.7 : 0),
    en: { noun: 'someone posing as a boss or a supplier', title: 'Fake boss or supplier',
      how: 'Someone pretends to be your manager or a company you pay, asks for gift cards, a quick transfer or a new bank account, and wants it kept quiet.',
      act: ['Confirm in person or on a number you already had.', 'If money left the account, call the bank immediately. The first hours matter most.'] },
    tr: { noun: 'müdür ya da tedarikçi taklidi', title: 'Sahte müdür ya da tedarikçi',
      how: 'Müdürün ya da ödeme yaptığın bir firma gibi yazıp hediye kartı, acil havale ya da yeni bir IBAN istiyorlar. Kimseye söylememeni de özellikle ekliyorlar.',
      act: ['Teyidi yüz yüze ya da önceden bildiğin bir numaradan al.', 'Para çıktıysa hemen bankayı ara. İlk saatler çok önemli.'] } },

  { id: 'remote', test: (s) => (s.has('remote-access') ? 0.96 : 0),
    en: { noun: 'a remote access scam', title: 'Remote access scam',
      how: 'Once connected they see your screen, open your bank app and read the codes that arrive.',
      act: ['Don\'t install it. If you did, turn off the internet and uninstall it.', 'Call your bank and change your passwords from another device.'] },
    tr: { noun: 'uzaktan bağlantı dolandırıcılığı', title: 'Uzaktan bağlantı dolandırıcılığı',
      how: 'Bağlandıkları anda ekranını görüyor, banka uygulamanı açıyor, gelen kodları okuyorlar.',
      act: ['Programı kurma. Kurduysan interneti kapat ve sil.', 'Bankanı ara, şifrelerini başka bir cihazdan değiştir.'] } },

  { id: 'delivery', test: (s) => {
      if (!s.has('delivery-lure') && !(s.kinds.has('cargo') && s.link)) return 0;
      if (!s.link) return s.has('small-fee') ? 0.6 : 0.2;
      return s.strongLink ? 0.92 : s.badLink || s.has('unknown-link') ? 0.85 : 0.2;
    },
    en: { noun: 'a fake delivery message', title: 'Fake delivery message',
      how: 'A small fee or an “incomplete address” leads to a copy of the cargo company\'s site. The real target is your card number.',
      act: ['Don\'t use the link. Look up the tracking number in the company\'s own app or site.', 'Entered your card? Call your bank and have it blocked.'] },
    tr: { noun: 'sahte bir kargo mesajı', title: 'Sahte kargo mesajı',
      how: 'Küçük bir ücret ya da “eksik adres” bahanesiyle kargo sitesinin kopyasına götürüyor. Asıl hedef kart bilgin.',
      act: ['Linke girme. Takip numarasını kargo firmasının kendi uygulamasından ya da sitesinden sorgula.', 'Kartını girdiysen bankanı arayıp kapattır.'] } },

  { id: 'gov', test: (s) => {
      const gov = s.kinds.has('gov') || s.has('link-fakegov') || s.has('debt-lure');
      if (!gov) return 0;
      return s.strongLink ? 0.9 : s.badLink || s.has('unknown-link') ? 0.8 : s.link ? 0.2 : s.has('legal-threat') ? 0.45 : 0;
    },
    en: { noun: 'a fake government notice', title: 'Fake government notice',
      how: 'A fine, debt or payment in the state\'s name sends you to a copy of the official login page, which collects your password and card.',
      act: ['Type the official address yourself and check there. In Türkiye that\'s turkiye.gov.tr.', 'Entered your password? Change it now, and call your bank if you gave card details.'] },
    tr: { noun: 'sahte bir devlet bildirimi', title: 'Sahte devlet bildirimi',
      how: 'Ceza, borç ya da ödeme bahanesiyle resmî giriş sayfasının kopyasına yönlendiriyor; şifreni ve kart bilgini topluyor.',
      act: ['turkiye.gov.tr adresini tarayıcıya kendin yazıp oradan kontrol et.', 'Şifreni girdiysen hemen değiştir, kart bilgisi verdiysen bankanı ara.'] } },

  { id: 'bank', test: (s) => {
      if (!s.kinds.has('bank')) return s.has('card-request') && s.link ? 0.6 : 0;
      return s.strongLink ? 0.92 : s.badLink || s.has('unknown-link') ? 0.7 : s.any('callback', 'card-request') ? 0.6 : 0.1;
    },
    en: { noun: 'a fake bank alert', title: 'Fake bank alert',
      how: 'A frightening message about your card pushes you to a copied login page or a fake call centre. Both want the same thing: your codes.',
      act: ['Open your bank\'s app yourself, or call the number on the back of your card.', 'Shared something? Call your bank now and block the card.'] },
    tr: { noun: 'sahte bir banka uyarısı', title: 'Sahte banka uyarısı',
      how: 'Kartınla ilgili korkutucu bir mesaj seni sahte giriş sayfasına ya da sahte müşteri hizmetlerine yönlendiriyor. İkisi de aynı şeyin peşinde: kodların.',
      act: ['Bankanın uygulamasını kendin aç ya da kartının arkasındaki numarayı ara.', 'Bilgi verdiysen hemen bankanı ara, kartını kapattır.'] } },

  { id: 'advancefee', test: (s) => (s.has('advance-fee') ? 0.85 : 0),
    en: { noun: 'an advance-fee scam', title: 'A fortune that needs a fee first',
      how: 'A stranger offers an inheritance, a donation or a bank transfer. First you pay a small charge, then another one. The money doesn\'t exist.',
      act: ['Don\'t answer, not even to say no.', 'Never send ID photos or bank details to claim money you didn\'t expect.'] },
    tr: { noun: 'servet vaadiyle masraf isteyen bir dolandırıcılık', title: 'Önce masraf, sonra servet',
      how: 'Tanımadığın biri miras, bağış ya da havale teklif ediyor. Önce küçük bir masraf ödüyorsun, sonra bir tane daha. O para hiç yok.',
      act: ['Cevap verme, reddetmek için bile yazma.', 'Beklemediğin bir para için kimlik fotoğrafı ya da banka bilgisi gönderme.'] } },

  { id: 'callback', test: (s) => (s.has('callback') ? 0.85 : 0),
    en: { noun: 'a fake invoice scam', title: 'Fake invoice with a phone number',
      how: 'You never bought anything. They want you to call and “cancel”, then ask for remote access or a refund that ends up draining your account.',
      act: ['Don\'t call the number.', 'Look at your card statement. No charge there means there is no subscription.'] },
    tr: { noun: 'sahte bir fatura tuzağı', title: 'Telefon numaralı sahte fatura',
      how: 'Ortada bir alışveriş yok. İstedikleri “iptal” için araman; telefonda uzaktan bağlantı ya da iade bahanesiyle hesabını boşaltıyorlar.',
      act: ['Numarayı arama.', 'Kart ekstrene bak. Orada çekim yoksa abonelik de yok.'] } },

  { id: 'quishing', test: (s) => (s.has('att-qr') || (s.kind === 'qr' && s.badLink) ? 0.85 : s.has('qr-in-mail') ? 0.6 : 0),
    en: { noun: 'QR code phishing', title: 'QR code phishing',
      how: 'The QR code moves you to your phone, away from the protections on your computer, and hides the address until it\'s too late.',
      act: ['Don\'t scan it. Open the service yourself.', 'On parking meters and posters, check that a sticker isn\'t covering the original code.'] },
    tr: { noun: 'QR kodlu bir oltalama', title: 'QR kodlu oltalama',
      how: 'QR kod seni bilgisayarındaki korumalardan uzaklaştırıp telefona taşıyor, adresi de son ana kadar gizliyor.',
      act: ['Okutma. Servisi kendin aç.', 'Otopark ve afişlerdeki kodların üzerine sonradan etiket yapıştırılmış mı, bak.'] } },

  { id: 'credential', test: (s) => {
      if (s.any('html-form', 'att-html-login')) return 0.95;
      const lures = s.count('credential-request', 'password-expiry', 'mailbox-lure', 'account-threat', 'card-request', 'signin-alert');
      if (s.has('att-html')) return lures ? 0.9 : 0.75;
      if (lures && s.strongLink) return 0.88;
      if (lures > 1 && (s.badLink || s.has('unknown-link'))) return 0.8;
      if (s.any('password-expiry', 'mailbox-lure') && s.has('unknown-link')) return 0.75;
      if (s.strong('url-victim-email')) return 0.8;
      return lures && s.badLink ? 0.5 : 0;
    },
    en: { noun: 'a trap to steal your password', title: 'Fake login page',
      how: 'It invents a problem with your account and sends you to a copy of the login page. What you type goes straight to the attacker, sometimes along with your one-time code.',
      act: ['Open the service from your own bookmark or app, not from the message.', 'Typed your password? Change it now and sign out of all devices.'] },
    tr: { noun: 'şifreni çalmak için kurulmuş bir tuzak', title: 'Sahte giriş sayfası',
      how: 'Hesabında bir sorun varmış gibi yapıp seni giriş sayfasının kopyasına gönderiyor. Yazdıkların, bazen tek kullanımlık kodunla birlikte, doğrudan saldırgana gidiyor.',
      act: ['Siteyi mesajdan değil, kendi kaydettiğin adresten ya da uygulamadan aç.', 'Şifreni girdiysen hemen değiştir, tüm cihazlardan çıkış yap.'] } },

  { id: 'prize', test: (s) => (!s.has('reward') ? 0 : s.strongLink || s.any('small-fee', 'callback') ? 0.88 : s.badLink || s.any('unknown-link', 'sender-invalid', 'sender-random', 'sender-styled', 'sender-free-host') ? 0.7 : 0),
    en: { noun: 'a prize scam', title: 'Prize or payout scam',
      how: 'The prize is the bait. The price is a small fee, your card or your ID.',
      act: ['If you didn\'t enter, you didn\'t win.', 'Never pay a fee to receive a prize or a refund.'] },
    tr: { noun: 'sahte bir ödül mesajı', title: 'Ödül ya da ikramiye tuzağı',
      how: 'Ödül yem. Karşılığında istenen küçük ücret, kart bilgisi ya da kimlik ise asıl hedef.',
      act: ['Katılmadığın çekilişi kazanamazsın.', 'Ödül ya da iade almak için hiçbir ücret ödeme.'] } },

  { id: 'job', test: (s) => (s.has('job-scam') ? (s.has('platform-switch') ? 0.85 : s.kind === 'email' ? 0.5 : 0.6) : 0),
    en: { noun: 'a fake job offer', title: 'Fake easy job',
      how: 'The first tasks really pay, to earn your trust. Then you have to deposit money to unlock the bigger ones.',
      act: ['Real employers don\'t hire through WhatsApp without an interview.', 'Never send money in order to earn money.'] },
    tr: { noun: 'sahte bir iş teklifi', title: 'Sahte kolay iş',
      how: 'İlk görevlerin parasını gerçekten ödüyorlar ki güvenesin. Sonra daha büyük görevler için önce senin para yatırman gerekiyor.',
      act: ['Gerçek işveren mülakat yapmadan WhatsApp\'tan işe almaz.', 'Para kazanmak için para gönderme.'] } },

  { id: 'invest', test: (s) => (s.has('investment') ? 0.7 : 0),
    en: { noun: 'an investment scam', title: 'Investment scam',
      how: 'You\'ll see fake profits in a fake app. Withdrawing them always requires one more payment.',
      act: ['Check the firm\'s licence with the regulator (SPK in Türkiye) before sending money.'] },
    tr: { noun: 'yatırım dolandırıcılığı', title: 'Yatırım dolandırıcılığı',
      how: 'Sahte bir uygulamada sahte kârlar göreceksin. Çekmek istediğinde hep bir ödeme daha gerekecek.',
      act: ['Para göndermeden önce firmanın lisansını SPK\'dan kontrol et.'] } },

  { id: 'spoof', test: (s) => (s.any('sender-lookalike', 'auth-dmarc-fail') || (s.has('display-name-brand') && (s.badLink || s.any('sender-invalid', 'mailto-trap', 'credential-request', 'account-threat', 'signin-alert', 'urgency', 'mailbox-lure', 'card-request'))) ? 0.75 : 0),
    en: { noun: 'a message sent in someone else\'s name', title: 'Forged sender',
      how: 'The message uses someone else\'s name to borrow their credibility.',
      act: ['Don\'t reply and don\'t click. Contact the organisation through its own website.', 'At work, forward it to your IT or security team.'] },
    tr: { noun: 'başkasının adıyla gönderilmiş bir mesaj', title: 'Sahte gönderen',
      how: 'Mesaj, güven kazanmak için başkasının adını kullanıyor.',
      act: ['Cevap verme, tıklama. Kuruma kendi sitesinden ulaş.', 'İş yerindeysen bilgi işlem ya da güvenlik ekibine ilet.'] } },

  { id: 'phish', test: (s) => (s.strongLink ? 0.55 : s.badLink && (s.weakFlags > 1 || s.any('sender-invalid', 'sender-random', 'sender-styled', 'sender-free-host')) ? 0.45 : 0),
    en: { noun: 'phishing', title: 'Phishing',
      how: 'The link leads somewhere other than it suggests. Most pages like this exist to collect passwords or cards.',
      act: ['Don\'t open the link. If you did, don\'t type anything there.'] },
    tr: { noun: 'oltalama', title: 'Oltalama',
      how: 'Link, göründüğünden başka bir yere gidiyor. Bu tür sayfaların çoğu şifre ya da kart bilgisi toplamak için var.',
      act: ['Linki açma. Açtıysan oraya hiçbir şey yazma.'] } },
];

export function pickPlaybook(signals) {
  let best = null;
  for (const p of PLAYBOOKS) {
    const c = p.test(signals);
    if (c > 0.3 && (!best || c > best.confidence)) best = { id: p.id, confidence: c };
  }
  return best;
}
export const playbookText = (id, lang) => PLAYBOOKS.find((p) => p.id === id)?.[lang] ?? null;
