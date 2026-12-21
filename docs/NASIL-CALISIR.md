# Zoka nasıl çalışıyor?

Projeyi birine anlatırken ya da mülakatta sorulduğunda işine yarayacak kadar ayrıntı. Yanında kodu da aç: hepsi `assets/js/engine` içinde.

## Bir mesajın yolculuğu

1. **Tanıma** (`index.js`). Yapıştırılan şey ham e-posta mı, iletilmiş e-posta mı, tek link mi, kısa mesaj mı?
2. **Ayrıştırma** (`mime.js`, `html.js`). E-posta parçalara bölünür, base64 ve quoted-printable çözülür. HTML hiçbir zaman sayfaya basılmaz, sadece okunur; gizli yazılar ayrı tutulur.
3. **Kontroller**. Her kontrol bir *bulgu* üretir: kimliği, ciddiyeti ve metindeki yeri.
4. **Puan** (`score.js`). Bulgular tek sayıya iner.
5. **Anlatım** (`rules.js`, `playbooks.js`, `summary.js`). Bulgular iki dilde cümleye çevrilir, dolandırıcılığın türü adlandırılır.

## Taklit alan adları (`domain.js`)

Önce adresin sahibini belirleyen kısım bulunur. `ziraatbank.com.tr.guvenli-giris.site` adresinin sahibi `guvenli-giris.site` adresini alan kişidir; öndeki kısmı istediği gibi yazabilir. Sonra dört şeye bakılır:

- **Benzer karakter:** `rn` → `m`, `1` → `l`, Kiril `а` → `a`. İsim "iskeletine" indirilir ve markalarla karşılaştırılır.
- **Yazım hatası:** Düzenleme mesafesi, yani bir kelimeyi diğerine çevirmek için gereken harf değişikliği sayısı.
- **Ekli isim:** `ptt-kargotakip` gibi, marka + inandırıcı kelime.
- **Alt alan adı:** Markanın gerçek adresinin öne yazılması.

Bu kontrol en popüler 10.000 alan adında denenip yanlış alarmlar azaltıldı (Tranco listesi, 16 alarm kaldı).

## SPF, DKIM, DMARC (`headers.js`, `dkim.js`)

- **SPF:** Alan adının sahibi "benim adıma şu sunucular gönderebilir" diye yayın yapar.
- **DKIM:** Gönderen sunucu mesajı imzalar. Zoka imzayı kendisi de doğrular: gövdenin SHA-256 özetini hesaplar, açık anahtarı DNS'ten alır, imzayı WebCrypto ile kontrol eder. RFC 8463'teki örnek mesajla test edilir.
- **DMARC:** İkisinden en az biri geçmeli *ve* görünen gönderen adresiyle uyuşmalı.

Saldırgan kendi yazdığı sahte bir "hepsi geçti" başlığı ekleyebilir. Bu yüzden sadece alıcı sunucunun yazdığı sonuca güvenilir. DMARC'ın geçmesi de mesajı dürüst yapmaz: dolandırıcı kendi alan adını kusursuz imzalayabilir.

## Puan nasıl hesaplanıyor?

Her bulgu bağımsız bir kanıt gibi ele alınır. Ağırlığı 0,32 olan bir bulgu şüphesizliğin %68'ini bırakır, ikincisi kalanın yine %68'ini:

```
puan = 100 × (1 − (1−a₁)(1−a₂)(1−a₃)…)
```

Böylece birkaç zayıf işaret tek başına alarm çalmaz ama aynı yöne bakan işaretler hızla birikir. Aynı bulgu tekrarlanırsa ağırlığı yarıya iner. Mesajın gerçekten kurumdan geldiği kanıtlanmışsa puan düşer. Uzun metinlerde kelimeye dayalı işaretler zayıflatılır, çünkü uzun bir bültende "hemen" demek normaldir.

Eşikler: 70+ dolandırıcılık, 40+ şüpheli, 15+ dikkat.

Puan bir olasılık değildir. "80" yüzde 80 ihtimal demek değil, "birbirini destekleyen güçlü işaretler var" demektir.

## Neden yapay zekâ değil, kural?

- Mesaj cihazdan çıkmıyor.
- Her kararın nedeni gösterilebiliyor.
- Aynı mesaj her zaman aynı sonucu veriyor.

Bedeli: Hiç görmediği bir numarayı kaçırabilir. Dil modeli bu noktada daha esnek olurdu.

## Aracın kendi güvenliği

Bu araca doğası gereği zararlı içerik yapıştırılıyor. O yüzden:

- Mesajdan gelen hiçbir şey HTML olarak eklenmez, hep düz metin (`ui/dom.js`).
- İçerik güvenlik politikası (CSP) sayfada dışarıdan betik çalışmasını engeller.
- Ekler çalıştırılmaz.
- CSV çıktısında `=` ile başlayan hücreler etkisizleştirilir (formül enjeksiyonu).
- Aşırı uzun ve bozuk girdilerle test edilir; kötü yazılmış bir düzenli ifade sayfayı kilitleyebilir (ReDoS).

## Sorulabilecek sorular

**Yanlış alarmı neden bu kadar önemsedin?** Sürekli "kurt var" diyen araç kapatılır. Kullanmayan için yakalama oranı sıfırdır.

**%63 düşük değil mi?** Tek başına bir e-posta filtresi için evet. Setin içinde sıradan spam ve pek çok dil var, ayrıca araç itibar listesi kullanmıyor. "Dikkat" seviyesi dahil %79.

**Ölçüm adil mi?** Kuralları ayarladığım e-postalarla ölçtüklerim ayrı. Yine de aynı kaynaktan geldikleri için gerçek hayatta sonuç farklı olabilir.

**Neyi geliştirirdin?** Resimdeki yazıyı okuma, daha fazla dil, güncel normal e-postalarla ölçüm, tarayıcı eklentisi.
