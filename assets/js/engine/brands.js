// Brands that scammers love to imitate, with the domains they really use.
//
// labels   words that count as this brand inside a domain name
// mention  how the brand shows up in text. Some names are ordinary Turkish or
//          English words ("garanti" = guarantee, "sahibinden" = from the owner),
//          so those need a stricter pattern.
// casual   people mention these all the time ("WhatsApp'tan yaz"), so a body
//          mention only counts next to account or security words.

const B = (id, name, kind, domains, o = {}) => ({
  id, name, kind, domains,
  labels: o.labels ?? [...new Set(domains.map((d) => d.split('.')[0]))].filter((l) => l.length > 3),
  mention: o.mention ?? new RegExp(`\\b${name.toLowerCase().replace(/[^a-z0-9]+/g, '\\s?')}\\b`),
  cased: o.cased,
  casual: !!o.casual,
  gov: !!o.gov,
});

export const BRANDS = [
  // Türkiye: government
  B('edevlet', 'e-Devlet', 'gov', ['turkiye.gov.tr'], { gov: true, labels: ['edevlet', 'turkiye'], mention: /\be-?\s?devlet\b/ }),
  B('ptt', 'PTT', 'cargo', ['ptt.gov.tr', 'pttavm.com', 'epttavm.com'], { labels: ['ptt', 'pttkargo', 'pttavm'], cased: /\bPTT\b/, mention: /\bptt\s?(kargo|avm|express)\b/ }),
  B('hgs', 'HGS', 'gov', ['ptt.gov.tr', 'kgm.gov.tr'], { gov: true, labels: ['hgs', 'ogs'], cased: /\b(HGS|OGS)\b/, mention: /\b(hgs|ogs)\s?(ihlal|gecis|bakiye|borc|ceza)\w*/ }),
  B('sgk', 'SGK', 'gov', ['sgk.gov.tr'], { gov: true, labels: ['sgk'], cased: /\bSGK\b/, mention: /\bsosyal guvenlik kurumu\b/ }),
  B('gib', 'Gelir İdaresi', 'gov', ['gib.gov.tr'], { gov: true, labels: ['gib', 'vergidairesi', 'ivd'], cased: /\bG[İI]B\b/, mention: /\bgelir idaresi\b|\bvergi dairesi\b/ }),
  B('egm', 'Emniyet', 'gov', ['egm.gov.tr'], { gov: true, labels: ['egm', 'emniyet'], cased: /\bEGM\b/, mention: /\bemniyet (genel )?mudurlugu\b/ }),
  B('uyap', 'UYAP', 'gov', ['uyap.gov.tr', 'adalet.gov.tr'], { gov: true, labels: ['uyap'], mention: /\buyap\b/ }),
  B('mhrs', 'MHRS', 'gov', ['mhrs.gov.tr'], { gov: true, labels: ['mhrs'], mention: /\bmhrs\b/ }),

  B('osym', 'ÖSYM', 'gov', ['osym.gov.tr'], { gov: true, labels: ['osym'], mention: /\bosym\b/ }),
  B('kizilay', 'Kızılay', 'gov', ['kizilay.org.tr', 'kanver.org'], { labels: ['kizilay'], mention: /\bkizilay\b/ }),
  B('afad', 'AFAD', 'gov', ['afad.gov.tr'], { gov: true, labels: ['afad'], cased: /\bAFAD\b/, mention: /\bafad\b/ }),

  // Türkiye: banks and wallets
  B('ziraat', 'Ziraat Bankası', 'bank', ['ziraatbank.com.tr', 'ziraatkatilim.com.tr'], { labels: ['ziraat', 'ziraatbank', 'ziraatbankasi'], mention: /\bziraat\s?(bank|katilim)\w*/ }),
  B('isbank', 'İş Bankası', 'bank', ['isbank.com.tr'], { labels: ['isbank', 'isbankasi', 'iscep'], mention: /\b(turkiye )?is bankasi\w*|\bisbank\b|\bis\s?cep\b/ }),
  B('garanti', 'Garanti BBVA', 'bank', ['garantibbva.com.tr', 'garanti.com.tr'], { labels: ['garantibbva', 'garanti', 'garantibank'], mention: /\bgaranti (bbva|bankasi|bank)\w*/ }),
  B('akbank', 'Akbank', 'bank', ['akbank.com', 'akbank.com.tr'], { labels: ['akbank'] }),
  B('yapikredi', 'Yapı Kredi', 'bank', ['yapikredi.com.tr', 'worldcard.com.tr'], { labels: ['yapikredi', 'yapikredibank'], mention: /\byapi\s?kredi\w*/ }),
  B('halkbank', 'Halkbank', 'bank', ['halkbank.com.tr'], { labels: ['halkbank'] }),
  B('vakifbank', 'VakıfBank', 'bank', ['vakifbank.com.tr', 'vakifkatilim.com.tr'], { labels: ['vakifbank'], mention: /\bvakif\s?bank\w*/ }),
  B('qnb', 'QNB', 'bank', ['qnb.com.tr', 'qnbfinansbank.com', 'qnb.com'], { labels: ['qnb', 'qnbfinansbank', 'finansbank'], cased: /\bQNB\b/, mention: /\bfinansbank\b/ }),
  B('denizbank', 'DenizBank', 'bank', ['denizbank.com'], { labels: ['denizbank'], mention: /\bdeniz\s?bank\w*/ }),
  B('teb', 'TEB', 'bank', ['teb.com.tr'], { labels: ['teb', 'cepteteb'], cased: /\bTEB\b/, mention: /\bcepteteb\b/ }),
  B('kuveytturk', 'Kuveyt Türk', 'bank', ['kuveytturk.com.tr'], { labels: ['kuveytturk'], mention: /\bkuveyt\s?turk\b/ }),
  B('enpara', 'Enpara', 'bank', ['enpara.com', 'enpara.com.tr'], { labels: ['enpara'] }),
  B('papara', 'Papara', 'bank', ['papara.com'], { labels: ['papara'] }),
  B('ininal', 'ininal', 'bank', ['ininal.com'], { labels: ['ininal'] }),

  // Türkiye: cargo, telecom, shopping
  B('yurtici', 'Yurtiçi Kargo', 'cargo', ['yurticikargo.com'], { labels: ['yurticikargo', 'yurtici'], mention: /\byurtici\s?kargo\b/ }),
  B('aras', 'Aras Kargo', 'cargo', ['araskargo.com.tr'], { labels: ['araskargo'], mention: /\baras\s?kargo\b/ }),
  B('mng', 'MNG Kargo', 'cargo', ['mngkargo.com.tr'], { labels: ['mngkargo', 'mng'], mention: /\bmng\s?kargo\b/ }),
  B('surat', 'Sürat Kargo', 'cargo', ['suratkargo.com.tr'], { labels: ['suratkargo'], mention: /\bsurat\s?kargo\b/ }),
  B('hepsijet', 'HepsiJet', 'cargo', ['hepsijet.com'], { labels: ['hepsijet'], mention: /\bhepsi\s?jet\b/ }),
  B('turkcell', 'Turkcell', 'telecom', ['turkcell.com.tr', 'turkcell.com', 'superonline.com'], { labels: ['turkcell', 'superonline'] }),
  B('vodafone', 'Vodafone', 'telecom', ['vodafone.com.tr', 'vodafone.com', 'vodafone.co.uk', 'vodafone.de'], { labels: ['vodafone'] }),
  B('turktelekom', 'Türk Telekom', 'telecom', ['turktelekom.com.tr'], { labels: ['turktelekom'], mention: /\bturk\s?telekom\b/ }),
  B('trendyol', 'Trendyol', 'commerce', ['trendyol.com', 'trendyol-milla.com'], { labels: ['trendyol'] }),
  B('hepsiburada', 'Hepsiburada', 'commerce', ['hepsiburada.com'], { labels: ['hepsiburada'] }),
  B('sahibinden', 'sahibinden.com', 'commerce', ['sahibinden.com'], { labels: ['sahibinden'], mention: /\bsahibinden\.com\b/ }),
  B('letgo', 'letgo', 'commerce', ['letgo.com'], { labels: ['letgo'], mention: /\bletgo\b/ }),
  B('a101', 'A101', 'commerce', ['a101.com.tr'], { labels: ['a101'], mention: /\ba\s?101\b/ }),
  B('bim', 'BİM', 'commerce', ['bim.com.tr'], { labels: ['bimmarket'], cased: /\bB[İI]M\b/, mention: /\bbim market\w*/ }),
  B('migros', 'Migros', 'commerce', ['migros.com.tr', 'moneyclub.com.tr'], { labels: ['migros'] }),
  B('lcw', 'LC Waikiki', 'commerce', ['lcw.com', 'lcwaikiki.com'], { labels: ['lcwaikiki', 'waikiki'], mention: /\blc\s?waikiki\b/ }),
  B('yemeksepeti', 'Yemeksepeti', 'commerce', ['yemeksepeti.com'], { labels: ['yemeksepeti'] }),

  // Global: accounts and mail
  B('microsoft', 'Microsoft', 'tech', ['microsoft.com', 'microsoftonline.com', 'office.com', 'office365.com', 'microsoft365.com', 'outlook.com', 'live.com', 'hotmail.com', 'windows.com', 'azure.com', 'msn.com', 'onedrive.com', 'aka.ms', 'office.net', 'sharepoint.com', 'visualstudio.com', 'xbox.com', 'skype.com', 'microsoft.us', 'office365.us', 's-microsoft.com', 'sharepointonline.com', 'microsoftazuread-sso.com', 'microsoftpersonalcontent.com', 'microsoftapp.net'],
    { labels: ['microsoft', 'microsoftonline', 'microsoft365', 'office365', 'outlook', 'onedrive', 'sharepoint', 'office'], mention: /\bmicrosoft\b|\boffice\s?365\b|\bonedrive\b|\bsharepoint\b/ }),
  B('google', 'Google', 'tech', ['google.com', 'gmail.com', 'googlemail.com', 'youtube.com', 'google.com.tr', 'goo.gl', 'g.co', 'android.com', 'withgoogle.com', 'forms.gle', 'chrome.com', 'google.dev', 'google-analytics.com', 'googleapis.com', 'googlesource.com', 'gstatic.com', 'youtube-nocookie.com', 'youtu.be'],
    { labels: ['google', 'gmail', 'googlemail', 'youtube'], mention: /\bgoogle\b(?!\s?play)|\bgmail\b/, casual: true }),
  B('apple', 'Apple', 'tech', ['apple.com', 'icloud.com', 'me.com', 'itunes.com', 'apple.news', 'icloud-content.com', 'icloud.com.cn', 'mzstatic.com'],
    { labels: ['apple', 'icloud', 'itunes', 'appleid'], mention: /\bapple id\b|\bicloud\b|\bapple (support|security|destek)\w*/, cased: /\bApple\b(?! (Store|Pay|Watch|Music|TV|Podcasts))/, casual: true }),
  B('amazon', 'Amazon', 'commerce', ['amazon.com', 'amazon.com.tr', 'amazon.co.uk', 'amazon.de', 'amazon.fr', 'amazon.it', 'amazon.es', 'amazon.nl', 'amazon.ca', 'amazon.co.jp', 'amazon.in', 'amazon.com.au', 'amazon.com.mx', 'amazon.com.br', 'primevideo.com', 'amzn.to', 'a.co', 'media-amazon.com'],
    { labels: ['amazon', 'primevideo'] }),
  B('netflix', 'Netflix', 'media', ['netflix.com', 'nflxext.com', 'netflix.net', 'nflximg.com'], { labels: ['netflix'] }),
  B('spotify', 'Spotify', 'media', ['spotify.com', 'spotifymail.com', 'spotify.dev', 'scdn.co'], { labels: ['spotify'] }),
  B('disney', 'Disney+', 'media', ['disneyplus.com', 'disney.com'], { labels: ['disneyplus'], mention: /\bdisney\s?(\+|plus)/ }),
  B('facebook', 'Facebook', 'social', ['facebook.com', 'fb.com', 'fb.me', 'meta.com', 'messenger.com', 'facebookmail.com', 'metamail.com', 'facebook.net', 'fbcdn.net'],
    { labels: ['facebook', 'facebookmail', 'messenger'], mention: /\bfacebook\b|\bmeta (business|destek|support|ads)\w*/, casual: true }),
  B('instagram', 'Instagram', 'social', ['instagram.com', 'ig.me', 'cdninstagram.com', 'mail.instagram.com'], { labels: ['instagram'], casual: true }),
  B('whatsapp', 'WhatsApp', 'social', ['whatsapp.com', 'whatsapp.net', 'wa.me'], { labels: ['whatsapp'], casual: true }),
  B('telegram', 'Telegram', 'social', ['telegram.org', 't.me', 'telegram.me', 'telegram.dog', 'telegra.ph'], { labels: ['telegram'], casual: true }),
  B('linkedin', 'LinkedIn', 'social', ['linkedin.com', 'lnkd.in', 'licdn.com'], { labels: ['linkedin'], casual: true }),
  B('x', 'X (Twitter)', 'social', ['x.com', 'twitter.com', 't.co', 'twimg.com', 'ads-twitter.com'], { labels: ['twitter'], mention: /\btwitter\b/, casual: true }),
  B('tiktok', 'TikTok', 'social', ['tiktok.com', 'tiktokv.com', 'tiktokv.us', 'tiktokv.eu', 'tiktokw.us', 'tiktokw.eu', 'tiktokcdn.com', 'tiktok-row.net'], { labels: ['tiktok'], casual: true }),
  B('discord', 'Discord', 'social', ['discord.com', 'discord.gg', 'discordapp.com', 'discord.gift', 'discordapp.net', 'discord.media'], { labels: ['discord'], casual: true }),
  B('steam', 'Steam', 'media', ['steampowered.com', 'steamcommunity.com', 's.team'], { labels: ['steampowered', 'steamcommunity', 'steam'], cased: /\bSteam\b/, mention: /\bsteam (guard|hesab|account|cuzdan|wallet)\w*/, casual: true }),
  B('roblox', 'Roblox', 'media', ['roblox.com', 'roblox.net', 'rbxcdn.com'], { labels: ['roblox'] }),
  B('ikea', 'IKEA', 'commerce', ['ikea.com', 'ikea.com.tr'], { labels: ['ikea'], mention: /\bikea\b/ }),
  B('lidl', 'Lidl', 'commerce', ['lidl.com', 'lidl.de', 'lidl.co.uk', 'lidl.fr', 'lidl.es', 'lidl.nl', 'lidl.it'], { labels: ['lidl'], mention: /\blidl\b/ }),
  B('decathlon', 'Decathlon', 'commerce', ['decathlon.com', 'decathlon.com.tr', 'decathlon.fr', 'decathlon.es', 'decathlon.de'], { labels: ['decathlon'] }),
  B('docusign', 'DocuSign', 'work', ['docusign.com', 'docusign.net'], { labels: ['docusign'] }),
  B('adobe', 'Adobe', 'work', ['adobe.com', 'adobesign.com', 'acrobat.com', 'adobelogin.com', 'adobe.io'], { labels: ['adobe', 'acrobat'], casual: true }),
  B('dropbox', 'Dropbox', 'work', ['dropbox.com', 'dropboxusercontent.com', 'dropboxmail.com', 'db.tt', 'getdropbox.com', 'dropbox-dns.com', 'dropboxapi.com'], { labels: ['dropbox'] }),
  B('wetransfer', 'WeTransfer', 'work', ['wetransfer.com', 'we.tl'], { labels: ['wetransfer'] }),
  B('zoom', 'Zoom', 'work', ['zoom.us', 'zoom.com', 'zoomgov.com'], { labels: ['zoom'], cased: /\bZoom\b/, mention: /\bzoom (meeting|toplanti)\w*/, casual: true }),
  B('github', 'GitHub', 'work', ['github.com', 'githubusercontent.com', 'github.blog', 'ghcr.io'], { labels: ['github'], casual: true }),

  // Global: money and crypto
  B('paypal', 'PayPal', 'bank', ['paypal.com', 'paypal.me', 'paypalobjects.com', 'paypal-community.com', 'paypalcorp.com'], { labels: ['paypal'] }),
  B('binance', 'Binance', 'crypto', ['binance.com', 'binance.tr', 'binance.us', 'binance.info', 'bnbchain.org'], { labels: ['binance'] }),
  B('btcturk', 'BtcTurk', 'crypto', ['btcturk.com'], { labels: ['btcturk'] }),
  B('paribu', 'Paribu', 'crypto', ['paribu.com'], { labels: ['paribu'] }),
  B('coinbase', 'Coinbase', 'crypto', ['coinbase.com'], { labels: ['coinbase'] }),
  B('metamask', 'MetaMask', 'crypto', ['metamask.io'], { labels: ['metamask'] }),
  B('trustwallet', 'Trust Wallet', 'crypto', ['trustwallet.com'], { labels: ['trustwallet'], mention: /\btrust wallet\b/ }),
  B('exodus', 'Exodus', 'crypto', ['exodus.com', 'exodus.io'], { labels: ['exoduswallet'], mention: /\bexodus\s+(?:wallet|desktop|movement)\b/ }),
  B('ripple', 'Ripple', 'crypto', ['ripple.com', 'xrpl.org'], { labels: ['ripple'], cased: /\bRipple\b/, mention: /\bripple\s+(?:labs|xrp)\b/ }),
  B('phantom', 'Phantom', 'crypto', ['phantom.app', 'phantom.com'], { labels: ['phantomwallet'], mention: /\bphantom\s+wallet\b/ }),
  B('kraken', 'Kraken', 'crypto', ['kraken.com'], { labels: ['kraken'], cased: /\bKraken\b/, mention: /\bkraken\s+(?:account|exchange|pro)\b/ }),
  B('bybit', 'Bybit', 'crypto', ['bybit.com'], { labels: ['bybit'] }),
  B('ledger', 'Ledger', 'crypto', ['ledger.com'], { labels: ['ledger'], cased: /\bLedger\b/, mention: /\bledger (live|wallet|nano)\b/ }),
  B('revolut', 'Revolut', 'bank', ['revolut.com', 'revolut.me'], { labels: ['revolut'] }),
  B('wise', 'Wise', 'bank', ['wise.com', 'transferwise.com'], { labels: ['transferwise', 'wise'], mention: /\btransferwise\b/ }),
  B('chase', 'Chase', 'bank', ['chase.com', 'jpmorganchase.com', 'jpmorgan.com'], { labels: ['chase', 'jpmorgan'], cased: /\bChase( Bank)?\b/, mention: /\bchase bank\b/ }),
  B('usbank', 'U.S. Bank', 'bank', ['usbank.com'], { labels: ['usbank'], mention: /\bu\.?s\.? bank\b/ }),
  B('bofa', 'Bank of America', 'bank', ['bankofamerica.com', 'bofa.com'], { labels: ['bankofamerica', 'bofa'] }),
  B('wellsfargo', 'Wells Fargo', 'bank', ['wellsfargo.com'], { labels: ['wellsfargo'], mention: /\bwells\s?fargo\b/ }),
  B('citi', 'Citibank', 'bank', ['citi.com', 'citibank.com'], { labels: ['citibank', 'citi'], mention: /\bciti\s?bank\b/ }),
  B('hsbc', 'HSBC', 'bank', ['hsbc.com', 'hsbc.co.uk', 'hsbc.com.tr', 'hsbc.com.hk'], { labels: ['hsbc'], mention: /\bhsbc\b/ }),
  B('barclays', 'Barclays', 'bank', ['barclays.co.uk', 'barclays.com', 'barclays.net'], { labels: ['barclays'] }),
  B('santander', 'Santander', 'bank', ['santander.com', 'santander.co.uk', 'bancosantander.es', 'santander.com.br'], { labels: ['santander'] }),
  B('ing', 'ING', 'bank', ['ing.com', 'ing.nl', 'ing.de', 'ing.be', 'ing.com.tr', 'ing.es', 'ing.it'], { labels: ['ing'], cased: /\bING( Bank)?\b/, mention: /\bing bank\b/ }),

  // Global: parcels, support, tax
  B('ispark', 'İSPARK', 'transit', ['ispark.istanbul'], { labels: ['ispark'], mention: /\bispark\b/ }),
  B('istanbulkart', 'İstanbulkart', 'transit', ['istanbulkart.istanbul'], { labels: ['istanbulkart'], mention: /\bistanbulkart\b/ }),
  B('paybyphone', 'PayByPhone', 'transit', ['paybyphone.com', 'paybyphone.co.uk'], { labels: ['paybyphone'], mention: /\bpaybyphone\b/ }),
  B('ringgo', 'RingGo', 'transit', ['ringgo.co.uk', 'myringgo.co.uk'], { labels: ['ringgo'], mention: /\bringgo\b/ }),
  B('polishtrains', 'PolishTrains', 'travel', ['polishtrains.eu'], { labels: ['polishtrains'], cased: /\bPolishTrains\b/, mention: /\bpolishtrains\b/ }),
  B('pkp', 'PKP Intercity', 'travel', ['intercity.pl', 'pkp.pl'], { labels: ['pkpintercity'], mention: /\bpkp\s?intercity\b/ }),
  B('flixbus', 'FlixBus', 'travel', ['flixbus.com', 'flixbus.pl', 'flixbus.de', 'flixbus.fr', 'flixbus.it', 'flixbus.es', 'flixbus.nl', 'flixbus.co.uk', 'flixbus.com.tr', 'flixbus.lt', 'flixbus.cz', 'flixbus.ro', 'flixbus.at', 'flixbus.ch', 'flixbus.se', 'flixbus.dk', 'flixbus.hu', 'flixbus.hr', 'flixbus.pt', 'flixbus.be', 'flixbus.ua', 'flixbus.in', 'flixbus.ca', 'flixtrain.com', 'flixtrain.de', 'flix.com'], { labels: ['flixbus', 'flixtrain'] }),
  B('ryanair', 'Ryanair', 'travel', ['ryanair.com', 'ryanairmail.com'], { labels: ['ryanair'] }),
  B('wizzair', 'Wizz Air', 'travel', ['wizzair.com'], { labels: ['wizzair'], mention: /\bwizz\s?air\b/ }),
  B('airbnb', 'Airbnb', 'travel', ['airbnb.com', 'airbnb.co.uk', 'airbnb.de', 'airbnb.fr', 'airbnb.es', 'airbnb.it', 'airbnb.nl', 'airbnb.pl', 'airbnb.com.tr', 'airbnb.ca', 'airbnb.com.au', 'airbnb.ie', 'airbnb.at', 'airbnb.ch', 'airbnb.be', 'airbnb.pt', 'airbnb.se', 'airbnb.dk', 'airbnb.no', 'airbnb.fi', 'airbnb.gr', 'airbnb.cz', 'airbnb.co.kr', 'airbnb.co.in', 'airbnb.jp', 'airbnb.mx', 'airbnb.com.br', 'airbnb.co.nz', 'airbnb.lt', 'airbnb.lv', 'airbnb.ru', 'airbnb.com.sg', 'airbnb.com.hk', 'airbnb.com.tw', 'airbnb.hu', 'airbnb.co.za', 'airbnbmail.com', 'muscache.com', 'abnb.me'], { labels: ['airbnb'] }),
  B('dhl', 'DHL', 'cargo', ['dhl.com', 'dhl.de', 'dhl.com.tr', 'dhlecommerce.com'], { labels: ['dhl', 'dhlexpress'], mention: /\bdhl\b/ }),
  B('fedex', 'FedEx', 'cargo', ['fedex.com'], { labels: ['fedex'] }),
  B('ups', 'UPS', 'cargo', ['ups.com'], { labels: ['ups', 'upsparcel'], cased: /\bUPS\b/, mention: /\bups (parcel|package|kargo|delivery)\b/ }),
  B('usps', 'USPS', 'cargo', ['usps.com', 'usps.gov'], { labels: ['usps'], mention: /\busps\b/ }),
  B('royalmail', 'Royal Mail', 'cargo', ['royalmail.com', 'parcelforce.com'], { labels: ['royalmail'], mention: /\broyal\s?mail\b/ }),
  B('evri', 'Evri', 'cargo', ['evri.com'], { labels: ['evri'], cased: /\bEvri\b/, mention: /\bevri (parcel|delivery)\b/ }),
  B('dpd', 'DPD', 'cargo', ['dpd.com', 'dpd.co.uk', 'dpd.de', 'dpd.fr'], { labels: ['dpd'], mention: /\bdpd\b/ }),
  B('norton', 'Norton', 'support', ['norton.com', 'nortonlifelock.com'], { labels: ['norton'], cased: /\bNorton\b/, mention: /\bnorton (360|antivirus|security|lifelock)\b/ }),
  B('mcafee', 'McAfee', 'support', ['mcafee.com', 'mcafee.net'], { labels: ['mcafee'] }),
  B('geeksquad', 'Geek Squad', 'support', ['geeksquad.com', 'bestbuy.com'], { labels: ['geeksquad'], mention: /\bgeek\s?squad\b/ }),
  B('irs', 'IRS', 'gov', ['irs.gov'], { labels: ['irs'], cased: /\bIRS\b/, mention: /\binternal revenue service\b/ }),
  B('hmrc', 'HMRC', 'gov', ['gov.uk', 'hmrc.gov.uk'], { labels: ['hmrc'], cased: /\bHMRC\b/, mention: /\bhm revenue\b/ }),
];

export const FREEMAIL = new Set(`gmail.com googlemail.com outlook.com outlook.com.tr hotmail.com hotmail.com.tr
live.com msn.com yahoo.com yahoo.co.uk ymail.com icloud.com me.com aol.com proton.me protonmail.com pm.me
gmx.com gmx.de gmx.net web.de mail.com zoho.com yandex.com yandex.ru yandex.com.tr mail.ru bk.ru inbox.ru
list.ru rambler.ru tutanota.com tuta.io mynet.com hushmail.com fastmail.com`.split(/\s+/));

// Bulk mail services. Links and envelopes on these domains are normal for newsletters.
export const ESP = new Set(`sendgrid.net list-manage.com mcusercontent.com mailchimpapp.net mandrillapp.com
mailgun.org mailgun.net sparkpostmail.com amazonses.com awstrack.me hubspotemail.net hubspotlinks.com hs-sites.com
exacttarget.com sfmc-content.com rs6.net constantcontact.com createsend.com cmail19.com cmail20.com
klaviyomail.com klclick.com customer.io customeriomail.com postmarkapp.com pstmrk.it mtasv.net braze.com
iterable.com intercom-mail.com sendinblue.com brevo.com sibautomation.com mailjet.com mjt.lu
relateddigital.com euromsg.net setrowid.com setrow.com zendesk.com freshdesk.com salesforce.com`.split(/\s+/));
