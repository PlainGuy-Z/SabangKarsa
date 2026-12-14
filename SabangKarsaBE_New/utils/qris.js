// Isi QRIS memakai format EMVCo: deretan "tag (2) panjang (2) nilai", ditutup CRC di tag 63.
const MAX_LENGTH = 512;
const MAX_AMOUNT = 10_000_000; // batas Bank Indonesia per transaksi QRIS

// Pesannya ditulis untuk admin dan aman ditampilkan apa adanya.
class QrisError extends Error {
  status = 400;
}

// CRC-16/CCITT-FALSE, seperti yang diminta spesifikasi.
function crc16(text) {
  let crc = 0xffff;
  for (const byte of Buffer.from(text, "utf8")) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function parseFields(payload) {
  const fields = [];
  for (let at = 0; at < payload.length; ) {
    const head = /^(\d{2})(\d{2})/.exec(payload.slice(at, at + 4));
    const value = head && payload.slice(at + 4, at + 4 + Number(head[2]));
    if (!head || value.length !== Number(head[2])) throw new QrisError("Isi QR tidak berbentuk QRIS");
    fields.push({ tag: head[1], value });
    at += 4 + value.length;
  }
  return fields;
}

const writeField = ({ tag, value }) => `${tag}${String(value.length).padStart(2, "0")}${value}`;

// Memeriksa bahwa ini QRIS rupiah yang utuh, lalu mengembalikan nama merchantnya.
function readQris(payload) {
  if (typeof payload !== "string" || !payload || payload.length > MAX_LENGTH) {
    throw new QrisError("Isi QR tidak berbentuk QRIS");
  }
  const fields = parseFields(payload);
  const get = (tag) => fields.find((field) => field.tag === tag)?.value;
  const last = fields[fields.length - 1];

  if (fields[0].tag !== "00" || fields[0].value !== "01") throw new QrisError("Isi QR tidak berbentuk QRIS");
  if (last.tag !== "63" || last.value.toUpperCase() !== crc16(payload.slice(0, -4))) {
    throw new QrisError("Kode pemeriksa (CRC) QRIS tidak cocok");
  }
  if (get("53") !== "360" || get("58") !== "ID") throw new QrisError("Bukan QRIS rupiah");
  const hasAccount = fields.some(({ tag }) => Number(tag) >= 26 && Number(tag) <= 51);
  if (!hasAccount || !get("59")) throw new QrisError("Data merchant pada QRIS tidak lengkap");

  return { merchant: get("59").trim() };
}

// QRIS dengan nominal tertanam, sehingga pembeli tidak mengetik apa pun.
function withAmount(payload, amount) {
  readQris(payload);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new QrisError("Nominal tidak sah");
  if (amount > MAX_AMOUNT) {
    throw new QrisError("Total melebihi batas QRIS Rp10.000.000 per transaksi. Hubungi admin.");
  }
  // 54 = nominal, 55-57 = tip, 63 = CRC. Semuanya disusun ulang.
  const fields = parseFields(payload).filter(({ tag }) => !["54", "55", "56", "57", "63"].includes(tag));
  const initiation = fields.find(({ tag }) => tag === "01");
  if (initiation) initiation.value = "12";
  else fields.splice(1, 0, { tag: "01", value: "12" });
  fields.splice(fields.findIndex(({ tag }) => tag === "53") + 1, 0, { tag: "54", value: String(amount) });

  const body = `${fields.map(writeField).join("")}6304`;
  return body + crc16(body);
}

module.exports = { QrisError, MAX_AMOUNT, crc16, parseFields, readQris, withAmount };
