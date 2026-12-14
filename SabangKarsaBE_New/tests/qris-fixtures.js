// Isi QRIS contoh untuk tes: merchant fiktif, tidak bisa dibayar sungguhan.
const QRCode = require("qrcode");
const { PNG } = require("pngjs");
const { crc16 } = require("../utils/qris");

const field = (tag, value) => `${tag}${String(value.length).padStart(2, "0")}${value}`;

function payload({ initiation = "11", currency = "360", merchant = "PLACEHOLDER", amount, tip = false } = {}) {
  const body = [
    field("00", "01"),
    field("01", initiation),
    field("26", field("00", "ID.CO.CONTOH.WWW") + field("01", "936000000000000000") + field("03", "UMI")),
    field("51", field("00", "ID.CO.QRIS.WWW") + field("02", "ID0000000000000") + field("03", "UMI")),
    field("52", "7011"),
    field("53", currency),
    ...(amount ? [field("54", amount)] : []),
    ...(tip ? [field("55", "01")] : []),
    field("58", "ID"),
    field("59", merchant),
    field("60", "SABANG"),
    field("61", "23514"),
  ].join("");
  return `${body}6304${crc16(`${body}6304`)}`;
}

// Susunannya sama dengan QRIS statis merchant GoPay sungguhan, datanya karangan.
function gopayLike() {
  const body = [
    field("00", "01"),
    field("01", "11"),
    field("26", field("00", "COM.GO-JEK.WWW") + field("01", "936009140000000000") + field("02", "G000000000") + field("03", "UMI")),
    field("51", field("00", "ID.CO.QRIS.WWW") + field("02", "ID0000000000000") + field("03", "UMI")),
    field("52", "4814"),
    field("53", "360"),
    field("58", "ID"),
    field("59", "NAMA CONTOH PANJANG, Puls"),
    field("60", "BANDA ACEH"),
    field("61", "23000"),
    field("62", field("07", "A01")),
  ].join("");
  return `${body}6304${crc16(`${body}6304`)}`;
}

const qrPng = (text, width = 400) => QRCode.toBuffer(text, { width, margin: 4 });

// Seperti poster QRIS asli: kode di tengah lembar besar dengan kepala berwarna.
async function posterPng(text) {
  const code = PNG.sync.read(await qrPng(text, 700));
  const page = new PNG({ width: 1400, height: 2000 });
  page.data.fill(255);
  for (let y = 0; y < 260; y += 1) {
    for (let x = 0; x < page.width; x += 1) page.data.set([200, 20, 40, 255], (y * page.width + x) * 4);
  }
  PNG.bitblt(code, page, 0, 0, code.width, code.height, 350, 700);
  return PNG.sync.write(page);
}

module.exports = { field, payload, gopayLike, qrPng, posterPng };
