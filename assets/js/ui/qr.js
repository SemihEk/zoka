// QR codes: the browser's own reader first, jsQR when there is none.
let lib;
const jsqr = () => (lib ??= import('../../../vendor/jsQR.js').then(() => self.jsQR));

export async function readQr(blob) {
  let img;
  try { img = await createImageBitmap(blob); } catch { return null; }
  if ('BarcodeDetector' in self) {
    try {
      const found = await new self.BarcodeDetector({ formats: ['qr_code'] }).detect(img);
      if (found.length) return [...new Set(found.map((x) => x.rawValue).filter(Boolean))];
    } catch { /* fall through */ }
  }
  const read = await jsqr();
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  for (const max of [900, 1600, 480]) {
    const k = Math.min(max === 480 ? 1 : 3, max / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    // A white border helps with codes cropped right to their edge.
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    const m = Math.round(c.width * 0.04);
    g.drawImage(img, m, m, c.width - 2 * m, c.height - 2 * m);
    const hit = read(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
    if (hit?.data) return [hit.data];
  }
  return [];
}
