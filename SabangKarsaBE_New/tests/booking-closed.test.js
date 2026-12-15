// Saklar admin "Tutup pemesanan sementara": pesanan baru ditolak, pesanan lama tidak terganggu.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { tokenFor, serve, fakeIpaymu, paymentPage, fakeLocks, fakeSettings, fakePendingCount } = require("./helpers");

const ITEM_ID = "65f0000000000000000000aa";
const CLOSED = { pemesanan_ditutup: true };
const MESSAGE = "Pemesanan belum dibuka sementara.";

const KINDS = [
  {
    name: "penginapan",
    routes: () => require("../routes/bookingPenginapanRoutes"),
    Product: require("../models/Penginapan"),
    Model: require("../models/Booking"),
    product: { _id: ITEM_ID, nama: "Villa Contoh", hargaPerMalam: 200000, jumlahKamarTersedia: 5 },
    body: { penginapan: ITEM_ID, check_in_date: "2027-03-01", check_out_date: "2027-03-04", jumlah_kamar: 1 },
  },
  {
    name: "rental",
    routes: () => require("../routes/bookingRentalRoutes"),
    Product: require("../models/Rental"),
    Model: require("../models/BookingRental"),
    product: { _id: ITEM_ID, name: "Motor Contoh", harga: 100000 },
    body: { rental: ITEM_ID, tanggalMulai: "2027-03-01", tanggalSelesai: "2027-03-04" },
  },
  {
    name: "pemandu wisata",
    routes: () => require("../routes/bookingTourGuideRoutes"),
    Product: require("../models/TourGuide"),
    Model: require("../models/BookingTourGuide"),
    product: { _id: ITEM_ID, name: "Pemandu Contoh", harga: 350000 },
    body: { tourGuide: ITEM_ID, tanggalMulai: "2027-03-01", tanggalSelesai: "2027-03-04", lokasiJemput: "Pelabuhan Balohan" },
  },
  {
    name: "paket",
    routes: () => require("../routes/bookingPaketRoutes"),
    Product: require("../models/PaketWisata"),
    Model: require("../models/BookingPaket"),
    product: { nama: "Snorkeling", hargaPerOrang: 150000, penyedia: "65f0000000000000000000ff" },
    body: { paket: ITEM_ID, tanggal: "2027-03-01", jumlahOrang: 2 },
  },
];

// Setiap tes memakai akun sendiri agar pembatas pemesanan tidak saling memakan.
let account = 0;
const nextToken = () => tokenFor({ id: `65f0000000000000000e${String(++account).padStart(4, "0")}` });

function fakeDatabase(t, kind, settings) {
  fakeLocks(t);
  fakePendingCount(t, 0);
  fakeSettings(t, settings);
  t.mock.method(kind.Product, "findById", async () => kind.product);
  t.mock.method(kind.Model, "find", async () => []);
  return t.mock.method(kind.Model, "create", async (doc) => ({
    ...doc,
    _id: "65f0000000000000000000bb",
    async save() {},
    async deleteOne() {},
  }));
}

async function order(t, kind, token = nextToken()) {
  const call = await serve(t, "/booking", kind.routes());
  return call("POST", "/", { token, body: kind.body });
}

describe("pemesanan ditutup", () => {
  for (const kind of KINDS) {
    test(`${kind.name}: ditolak 503 tanpa membuat pesanan`, async (t) => {
      const create = fakeDatabase(t, kind, CLOSED);
      const sent = fakeIpaymu(t, paymentPage);

      const res = await order(t, kind);

      assert.equal(res.status, 503);
      assert.equal(res.body.error, MESSAGE);
      assert.equal(create.mock.callCount(), 0);
      assert.equal(sent.length, 0);
    });
  }

  test("tetap ditolak walau QRIS sedang aktif", async (t) => {
    const create = fakeDatabase(t, KINDS[0], { qris_aktif: true, qris_payload: "isi-qris", pemesanan_ditutup: true });

    const res = await order(t, KINDS[0]);

    assert.equal(res.status, 503);
    assert.equal(create.mock.callCount(), 0);
  });

  test("pengaturan tanpa kolom pemesanan_ditutup berarti terbuka", async (t) => {
    const create = fakeDatabase(t, KINDS[0], { qris_aktif: false });
    fakeIpaymu(t, paymentPage);

    const res = await order(t, KINDS[0]);

    assert.equal(res.status, 201);
    assert.equal(create.mock.callCount(), 1);
  });

  test("tanpa login tetap 401 walau ditutup", async (t) => {
    fakeDatabase(t, KINDS[0], CLOSED);

    assert.equal((await order(t, KINDS[0], null)).status, 401);
  });
});

describe("satu kali baca pengaturan", () => {
  const PengaturanPembayaran = require("../models/PengaturanPembayaran");

  // Saklar dan metode diputuskan dari bacaan yang sama, jadi tidak ada celah di antara keduanya.
  for (const kind of KINDS.slice(0, 3)) {
    test(`${kind.name}: pengaturan dibaca sekali dan metodenya ikut bacaan itu`, async (t) => {
      const create = fakeDatabase(t, kind, null);
      const read = t.mock.method(PengaturanPembayaran, "findById", async () => ({ qris_aktif: true, qris_payload: "isi-qris" }));

      const res = await order(t, kind);

      assert.equal(res.status, 201);
      assert.equal(read.mock.callCount(), 1);
      assert.equal(create.mock.calls[0].arguments[0].metode_bayar, "qris");
    });
  }
});

describe("urutan pemeriksaan", () => {
  test("pembatas per akun jalan dulu, jadi spam tidak membaca database", async (t) => {
    fakeDatabase(t, KINDS[1], null);
    const read = t.mock.method(require("../models/PengaturanPembayaran"), "findById", async () => CLOSED);
    const token = nextToken();

    for (let i = 0; i < 20; i += 1) assert.equal((await order(t, KINDS[1], token)).status, 503, String(i));
    assert.equal((await order(t, KINDS[1], token)).status, 429);
    assert.equal(read.mock.callCount(), 20);
  });
});

describe("GET /payments/metode", () => {
  const ask = async (t, settings) => {
    fakeSettings(t, settings);
    const call = await serve(t, "/payments", require("../routes/paymentRoutes"));
    return call("GET", "/metode");
  };

  test("mengirim pemesanan_ditutup saat ditutup", async (t) => {
    const res = await ask(t, CLOSED);
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { metode: "ipaymu", pemesanan_ditutup: true });
  });

  test("tanpa pengaturan berarti terbuka", async (t) => {
    const res = await ask(t, null);
    assert.deepEqual(res.body, { metode: "ipaymu", pemesanan_ditutup: false });
  });
});
