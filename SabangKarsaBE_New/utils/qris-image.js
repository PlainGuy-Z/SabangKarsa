// Membaca QR dari gambar dan membuat gambar QR. Pustakanya baru dimuat saat dipakai,
// supaya server tetap hidup walaupun dependensi baru belum terpasang di VPS.
const MAX_PIXELS = 40 * 1000 * 1000;
const PNG_HEAD = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPG_HEAD = Buffer.from([0xff, 0xd8, 0xff]);

// Jenis dilihat dari isi berkas; nama dan tipe kiriman klien tidak dipercaya.
function imageType(buffer) {
  if (buffer.subarray(0, 8).equals(PNG_HEAD)) return "png";
  if (buffer.subarray(0, 3).equals(JPG_HEAD)) return "jpg";
  return null;
}

function pixels(buffer) {
  const type = imageType(buffer);
  if (type === "png") {
    // Ukuran dibaca dulu agar gambar raksasa tidak sempat dibongkar di memori.
    if (buffer.length < 24 || buffer.readUInt32BE(16) * buffer.readUInt32BE(20) > MAX_PIXELS) return null;
    return require("pngjs").PNG.sync.read(buffer);
  }
  if (type === "jpg") {
    return require("jpeg-js").decode(buffer, { useTArray: true, maxResolutionInMP: MAX_PIXELS / 1e6, maxMemoryUsageInMB: 512 });
  }
  return null;
}

// Latar transparan dianggap putih, lalu gambar diperkecil bila perlu.
function scaled({ data, width, height }, longest) {
  const ratio = Math.min(1, longest / Math.max(width, height));
  const w = Math.max(1, Math.round(width * ratio));
  const h = Math.max(1, Math.round(height * ratio));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const from = (Math.min(height - 1, Math.floor(y / ratio)) * width + Math.min(width - 1, Math.floor(x / ratio))) * 4;
      const alpha = data[from + 3] / 255;
      const to = (y * w + x) * 4;
      for (let c = 0; c < 3; c += 1) out[to + c] = data[from + c] * alpha + 255 * (1 - alpha);
      out[to + 3] = 255;
    }
  }
  return { data: out, width: w, height: h };
}

// Mengembalikan isi QR, atau null bila berkasnya bukan gambar berisi QR.
function decodeQr(buffer) {
  try {
    const image = pixels(buffer);
    if (!image) return null;
    const jsQR = require("jsqr");
    for (const longest of [1200, 800, 2000, Math.max(image.width, image.height)]) {
      const { data, width, height } = scaled(image, longest);
      const found = jsQR(data, width, height);
      if (found?.data) return found.data;
    }
    return null;
  } catch (err) {
    // Pustaka belum terpasang bukan salah gambarnya; jangan disamarkan.
    if (err.code === "MODULE_NOT_FOUND") throw err;
    return null; // berkas rusak
  }
}

const qrDataUrl = (text) => require("qrcode").toDataURL(text, { errorCorrectionLevel: "M", margin: 4, width: 600 });

module.exports = { imageType, decodeQr, qrDataUrl };
