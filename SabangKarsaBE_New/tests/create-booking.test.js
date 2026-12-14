const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const { USER, tokenFor, serve, fakeIpaymu, paymentPage, fakeLocks, fakeSettings, fakePendingCount } = require("./helpers");

const Penginapan = require("../models/Penginapan");
const Booking = require("../models/Booking");
const Rental = require("../models/Rental");
const BookingRental = require("../models/BookingRental");
const TourGuide = require("../models/TourGuide");
const BookingTourGuide = require("../models/BookingTourGuide");

const ITEM_ID = "65f0000000000000000000aa";
const BOOKING_ID = "65f0000000000000000000bb";
const PAGE = "https://sandbox.ipaymu.com/payment/SESSION-1";
const DATES = { start: "2027-03-01", end: "2027-03-04" }; // 3 hari

const KINDS = [
  {
    name: "penginapan",
    kind: "penginapan",
    routes: () => require("../routes/bookingPenginapanRoutes"),
    Product: Penginapan,
    Model: Booking,
    product: { _id: ITEM_ID, nama: "Villa Contoh", hargaPerMalam: 200000, jumlahKamarTersedia: 5 },
    body: { penginapan: ITEM_ID, check_in_date: DATES.start, check_out_date: DATES.end, jumlah_kamar: 2 },
    productKey: "penginapan",
    startKey: "check_in_date",
    endKey: "check_out_date",
    totalKey: "total_harga",
    total: 1200000,
    reference: `PNG-${BOOKING_ID}`,
    pageOf: (json) => json.payment_url,
  },
  {
    name: "rental",
    kind: "rental",
    routes: () => require("../routes/bookingRentalRoutes"),
    Product: Rental,
    Model: BookingRental,
    product: { _id: ITEM_ID, name: "Motor Contoh", harga: 100000 },
    body: { rental: ITEM_ID, tanggalMulai: DATES.start, tanggalSelesai: DATES.end },
    productKey: "rental",
    startKey: "tanggalMulai",
    endKey: "tanggalSelesai",
    totalKey: "totalHarga",
    total: 300000,
    reference: `RNT-${BOOKING_ID}`,
    pageOf: (json) => json.payment?.redirect_url,
  },
  {
    name: "pemandu wisata",
    kind: "tourGuide",
    routes: () => require("../routes/bookingTourGuideRoutes"),
    Product: TourGuide,
    Model: BookingTourGuide,
    product: { _id: ITEM_ID, name: "Pemandu Contoh", harga: 350000 },
    body: { tourGuide: ITEM_ID, tanggalMulai: DATES.start, tanggalSelesai: DATES.end, lokasiJemput: "Pelabuhan Balohan" },
    productKey: "tourGuide",
    startKey: "tanggalMulai",
    endKey: "tanggalSelesai",
    totalKey: "totalHarga",
    total: 1050000,
    reference: `TG-${BOOKING_ID}`,
    pageOf: (json) => json.payment?.redirect_url,
  },
];

function fakeDatabase(t, kind, { existing = [], product = kind.product } = {}) {
  const log = { created: [], deleted: 0, saved: [], filters: [] };
  fakeLocks(t);
  fakePendingCount(t, 0);
  t.mock.method(kind.Product, "findById", async () => product);
  t.mock.method(kind.Model, "find", async (filter) => {
    log.filters.push(filter);
    return existing;
  });
  t.mock.method(kind.Model, "create", async (doc) => {
    log.created.push(doc);
    return {
      ...doc,
      _id: BOOKING_ID,
      async save() {
        log.saved.push(this.payment_id);
      },
      async deleteOne() {
        log.deleted += 1;
      },
    };
  });
  return log;
}

for (const kind of KINDS) {
  describe(`pesan ${kind.name}`, () => {
    const send = async (t, body = kind.body, token = tokenFor()) => {
      const call = await serve(t, "/booking", kind.routes());
      return call("POST", "/", { token, body });
    };

    test("memakai harga server walau pembeli mengirim harga sendiri", async (t) => {
      const log = fakeDatabase(t, kind);
      const sent = fakeIpaymu(t, paymentPage);

      const res = await send(t, { ...kind.body, totalHarga: 1, total_harga: 1, status_pembayaran: "paid" });

      assert.equal(res.status, 201);
      assert.equal(kind.pageOf(res.body), PAGE);
      assert.equal(log.created[0][kind.totalKey], kind.total);
      assert.equal(log.created[0].status_pembayaran, "pending");
      assert.equal(log.created[0].user, USER.id);
      assert.deepEqual(sent[0].body.price, [String(kind.total)]);
      assert.equal(sent[0].body.referenceId, kind.reference);
      assert.deepEqual(log.saved, ["SESSION-1"]);
    });

    test("mencatat penanda IP bila batas per IP dinyalakan", async (t) => {
      process.env.MAX_PENDING_PER_IP = "5";
      t.after(() => delete process.env.MAX_PENDING_PER_IP);
      const log = fakeDatabase(t, kind);
      fakeIpaymu(t, paymentPage);

      // Akun lain, agar tidak ikut memakan jatah pembatas permintaan tes lain.
      await send(t, kind.body, tokenFor({ id: "65f0000000000000000000cc" }));

      assert.match(log.created[0].ip_tag, /^[0-9a-f]{32}$/);
    });

    test("hanya pesanan lunas atau pending yang masih berlaku yang menahan tanggal", async (t) => {
      const log = fakeDatabase(t, kind);
      fakeIpaymu(t, paymentPage);

      await send(t);

      const [filter] = log.filters;
      assert.equal(filter[kind.productKey], ITEM_ID);
      assert.equal(filter.$or[0].status_pembayaran, "paid");
      assert.ok(filter.$or[1].createdAt.$gte instanceof Date);
      assert.deepEqual(filter[kind.startKey], { $lt: new Date(DATES.end) });
      assert.deepEqual(filter[kind.endKey], { $gt: new Date(DATES.start) });
    });

    test("menolak tanggal terbalik tanpa membuat pesanan", async (t) => {
      const log = fakeDatabase(t, kind);
      const sent = fakeIpaymu(t, paymentPage);

      const res = await send(t, { ...kind.body, [kind.startKey]: DATES.end, [kind.endKey]: DATES.start });

      assert.equal(res.status, 400);
      assert.equal(log.created.length, 0);
      assert.equal(sent.length, 0);
    });

    test("menolak operator query sebagai id", async (t) => {
      const log = fakeDatabase(t, kind);
      fakeIpaymu(t, paymentPage);

      const res = await send(t, { ...kind.body, [kind.productKey]: { $ne: null } });

      assert.equal(res.status, 400);
      assert.equal(log.filters.length, 0);
      assert.equal(log.created.length, 0);
    });

    test("menolak tanpa login", async (t) => {
      const log = fakeDatabase(t, kind);

      const res = await send(t, kind.body, null);

      assert.equal(res.status, 401);
      assert.equal(log.created.length, 0);
    });

    const QRIS_ON = { qris_aktif: true, qris_payload: "isi-qris" };
    const qrisPage = `/pesanan?tab=${kind.kind.toLowerCase()}&bayar=${BOOKING_ID}`;

    test("saat QRIS menyala: tanpa iPaymu, pesanan dicatat qris tanpa halaman bayar luar", async (t) => {
      const log = fakeDatabase(t, kind);
      fakeSettings(t, QRIS_ON);
      const sent = fakeIpaymu(t, paymentPage);

      const res = await send(t, { ...kind.body, metode_bayar: "ipaymu" }, tokenFor({ id: "65f0000000000000000000d1" }));

      assert.equal(res.status, 201);
      assert.equal(kind.pageOf(res.body), qrisPage);
      assert.equal(log.created[0].metode_bayar, "qris");
      assert.equal(log.created[0][kind.totalKey], kind.total);
      assert.equal(sent.length, 0);
      assert.equal(log.deleted, 0);
    });

    test("QRIS tetap jalan walau iPaymu belum diatur", async (t) => {
      const va = process.env.IPAYMU_VA;
      delete process.env.IPAYMU_VA;
      t.after(() => (process.env.IPAYMU_VA = va));
      fakeDatabase(t, kind);
      fakeSettings(t, QRIS_ON);

      assert.equal((await send(t, kind.body, tokenFor({ id: "65f0000000000000000000dd" }))).status, 201);
    });

    test("QRIS mati atau belum ada isinya: tetap iPaymu, pembeli tidak bisa memilih qris", async (t) => {
      for (const settings of [null, { qris_aktif: false, qris_payload: "isi-qris" }, { qris_aktif: true }]) {
        const log = fakeDatabase(t, kind);
        fakeSettings(t, settings);
        const sent = fakeIpaymu(t, paymentPage);

        const res = await send(t, { ...kind.body, metode_bayar: "qris" }, tokenFor({ id: "65f0000000000000000000ee" }));

        assert.equal(res.status, 201, JSON.stringify(settings));
        assert.equal(kind.pageOf(res.body), PAGE);
        assert.equal(log.created[0].metode_bayar, "ipaymu");
        assert.equal(sent.length, 1);
      }
    });

    // Harga satuan dipilih agar totalnya tepat di batas, lalu satu rupiah di atasnya per satuan.
    const priced = (total) => {
      const units = kind.total / (kind.product.harga ?? kind.product.hargaPerMalam);
      const price = total / units;
      return { ...kind.product, ...(kind.product.harga ? { harga: price } : { hargaPerMalam: price }) };
    };

    test("QRIS: total tepat Rp10.000.000 diterima, di atasnya ditolak sebelum pesanan dibuat", async (t) => {
      for (const [total, status, id] of [[10_000_000, 201, "a1"], [10_000_010, 400, "a2"], [45_000_000, 400, "a3"]]) {
        const log = fakeDatabase(t, kind, { product: priced(total) });
        fakeSettings(t, QRIS_ON);

        const res = await send(t, kind.body, tokenFor({ id: `65f0000000000000000000${id}` }));

        assert.equal(res.status, status, `${total}: ${JSON.stringify(res.body)}`);
        assert.equal(log.created.length, status === 201 ? 1 : 0);
        if (status === 400) assert.match(res.body.error, /Rp10\.000\.000/);
      }
    });

    test("iPaymu tidak ikut dibatasi oleh batas QRIS", async (t) => {
      const log = fakeDatabase(t, kind, { product: priced(45_000_000) });
      const sent = fakeIpaymu(t, paymentPage);

      const res = await send(t, kind.body, tokenFor({ id: "65f0000000000000000000a4" }));

      assert.equal(res.status, 201);
      assert.equal(log.created[0][kind.totalKey], 45_000_000);
      assert.deepEqual(sent[0].body.price, ["45000000"]);
    });

    test("menghapus pesanan bila halaman bayar gagal dibuat", async (t) => {
      const log = fakeDatabase(t, kind);
      fakeIpaymu(t, () => ({ status: 500, payload: { Status: 500, Message: "detail internal" } }));
      t.mock.method(console, "error", () => {});

      const res = await send(t);

      assert.equal(res.status, 502);
      assert.equal(log.deleted, 1);
      assert.doesNotMatch(JSON.stringify(res.body), /detail internal/);
    });

    test("tidak membuat pesanan bila iPaymu belum dikonfigurasi", async (t) => {
      const log = fakeDatabase(t, kind);
      const key = process.env.IPAYMU_API_KEY;
      delete process.env.IPAYMU_API_KEY;
      t.after(() => (process.env.IPAYMU_API_KEY = key));

      const res = await send(t);

      assert.equal(res.status, 503);
      assert.equal(log.created.length, 0);
    });
  });
}

describe("kamar penginapan", () => {
  const [kind] = KINDS;

  test("jumlah kamar berupa teks tidak melewati batas ketersediaan", async (t) => {
    const log = fakeDatabase(t, kind, { existing: [{ jumlah_kamar: 4 }] });
    fakeIpaymu(t, paymentPage);
    const call = await serve(t, "/booking", kind.routes());

    const res = await call("POST", "/", { token: tokenFor(), body: { ...kind.body, jumlah_kamar: "2" } });

    assert.equal(res.status, 400);
    assert.equal(log.created.length, 0);
  });
});
