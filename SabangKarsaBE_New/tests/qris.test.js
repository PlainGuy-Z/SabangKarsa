const { test } = require("node:test");
const assert = require("node:assert/strict");
const jpeg = require("jpeg-js");
const { PNG } = require("pngjs");
require("./helpers");

const { crc16, parseFields, readQris, withAmount, QrisError } = require("../utils/qris");
const { imageType, decodeQr, qrDataUrl } = require("../utils/qris-image");
const { field, payload, qrPng, posterPng } = require("./qris-fixtures");

const value = (text, tag) => parseFields(text).find((f) => f.tag === tag)?.value;
const reCrc = (body) => `${body}6304${crc16(`${body}6304`)}`;

test("CRC sesuai CRC-16/CCITT-FALSE", () => {
  assert.equal(crc16("123456789"), "29B1");
});

test("QRIS yang sah dibaca nama merchantnya", () => {
  assert.equal(readQris(payload({ merchant: "PONDOK SABANG" })).merchant, "PONDOK SABANG");
});

test("yang bukan QRIS rupiah yang utuh ditolak", () => {
  const good = payload();
  const bad = {
    kosong: "",
    teks: "https://contoh.test/bayar",
    "CRC salah": `${good.slice(0, -4)}0000`,
    "nama diubah": good.replace("PLACEHOLDER", "PENIPU12345"),
    terpotong: good.slice(0, 40),
    "bukan rupiah": payload({ currency: "840" }),
    "tanpa akun merchant": reCrc([field("00", "01"), field("53", "360"), field("58", "ID"), field("59", "X")].join("")),
    "bukan teks": 123,
    "terlalu panjang": "0".repeat(2000),
  };
  for (const [name, input] of Object.entries(bad)) assert.throws(() => readQris(input), QrisError, name);
});

test("nominal ditanam: dinamis, nominal tepat, CRC baru, data merchant tetap", () => {
  const before = payload();
  const after = withAmount(before, 1200000);

  assert.equal(value(after, "01"), "12");
  assert.equal(value(after, "54"), "1200000");
  assert.equal(value(after, "26"), value(before, "26"));
  assert.equal(value(after, "51"), value(before, "51"));
  assert.equal(value(after, "59"), "PLACEHOLDER");
  assert.equal(after.slice(-4), crc16(after.slice(0, -4)));
  assert.deepEqual(parseFields(after).map((f) => f.tag), ["00", "01", "26", "51", "52", "53", "54", "58", "59", "60", "61", "63"]);
  readQris(after);
});

test("nominal lama dan permintaan tip dibuang", () => {
  const after = withAmount(payload({ amount: "5000", tip: true }), 750000);
  assert.equal(value(after, "54"), "750000");
  assert.equal(value(after, "55"), undefined);
  assert.equal(parseFields(after).filter((f) => f.tag === "54").length, 1);
});

test("nominal yang tidak wajar ditolak", () => {
  for (const amount of [0, -5, 1.5, Number.NaN, "1000", 1e14, undefined]) {
    assert.throws(() => withAmount(payload(), amount), QrisError, String(amount));
  }
});

test("isi QR terbaca dari PNG, poster, JPG, dan latar transparan", async () => {
  const text = payload();
  const png = await qrPng(text);
  assert.equal(imageType(png), "png");
  assert.equal(decodeQr(png), text);
  assert.equal(decodeQr(await posterPng(text)), text);

  const raw = PNG.sync.read(png);
  const jpg = jpeg.encode({ data: raw.data, width: raw.width, height: raw.height }, 80).data;
  assert.equal(imageType(jpg), "jpg");
  assert.equal(decodeQr(jpg), text);

  const clear = PNG.sync.read(png);
  for (let i = 0; i < clear.data.length; i += 4) {
    if (clear.data[i] > 128) clear.data.set([0, 0, 0, 0], i);
  }
  assert.equal(decodeQr(PNG.sync.write(clear)), text);
});

test("berkas yang bukan gambar, rusak, raksasa, atau tanpa QR tidak membuat server jatuh", async () => {
  const blank = new PNG({ width: 50, height: 50 });
  blank.data.fill(255);
  const huge = Buffer.from(await qrPng("x"));
  huge.writeUInt32BE(100000, 16);
  huge.writeUInt32BE(100000, 20);

  for (const buffer of [Buffer.from("<svg/>"), Buffer.from("%PDF-1.4"), Buffer.alloc(0)]) {
    assert.equal(imageType(buffer), null);
    assert.equal(decodeQr(buffer), null);
  }
  assert.equal(decodeQr((await qrPng("x")).subarray(0, 40)), null);
  assert.equal(decodeQr(Buffer.from([0xff, 0xd8, 0xff, 0, 1, 2])), null);
  assert.equal(decodeQr(PNG.sync.write(blank)), null);
  assert.equal(decodeQr(huge), null);
});

test("QR untuk pembeli berisi nominal yang sama persis", async () => {
  const text = withAmount(payload(), 300000);
  const url = await qrDataUrl(text);
  assert.match(url, /^data:image\/png;base64,/);
  assert.equal(decodeQr(Buffer.from(url.split(",")[1], "base64")), text);
});
