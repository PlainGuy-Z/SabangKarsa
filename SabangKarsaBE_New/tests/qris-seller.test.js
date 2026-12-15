// Seller memutuskan bukti QRIS untuk layanannya sendiri; admin tetap bisa untuk semuanya.
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { tokenFor, serve, fakeAccount } = require("./helpers");
const { fakeOrders } = require("./qris-fake-db");

const Penginapan = require("../models/Penginapan");
const Rental = require("../models/Rental");
const transactionRoutes = require("../routes/transactionRoutes");

const HOUR = 60 * 60 * 1000;
const SELLER_1 = "65f000000000000000000051";
const SELLER_2 = "65f000000000000000000052";
const ADMIN = "65f0000000000000000000ad";
const BUYER = { _id: "65f000000000000000000001", name: "Budi", email: "b@a.test", no_hp: "0811" };
const ROOM = { _id: "65f0000000000000000000a1", nama: "Villa" }; // milik seller 1
const CAR = { _id: "65f0000000000000000000a2", name: "Motor" }; // milik seller 2
const UPLOADED = new Date("2027-01-01T00:00:00.000Z");
const STAY = "65f0000000000000000000c1";
const RIDE = "65f0000000000000000000c2";
const OTHER_STAY = "65f0000000000000000000c3";

const qrisOrder = (extra = {}) => ({
  user: BUYER, status_pembayaran: "pending", metode_bayar: "qris", createdAt: new Date(Date.now() - 2 * HOUR),
  qris: {
    status: "menunggu", diunggah_at: UPLOADED, nama_pengirim: "Budi", bukti_hash: "h".repeat(64),
    bukti_url: "https://res.cloudinary.com/test/image/authenticated/v1/sabangkarsa/bukti-bayar/x.png",
  },
  ...extra,
});
const stay = (id, extra) => qrisOrder({
  _id: id, penginapan: ROOM, check_in_date: new Date("2027-03-01"), check_out_date: new Date("2027-03-03"),
  jumlah_kamar: 1, total_harga: 500000, ...extra,
});
const ride = (id, extra) => qrisOrder({
  _id: id, rental: CAR, tanggalMulai: new Date("2027-03-01"), tanggalSelesai: new Date("2027-03-03"), totalHarga: 200000, ...extra,
});

async function setup(t, { role = "seller", seed } = {}) {
  const store = fakeOrders(t, seed ?? { penginapan: [stay(STAY)], rental: [ride(RIDE)] });
  const owners = { [Penginapan.modelName]: [[ROOM._id, SELLER_1]], [Rental.modelName]: [[CAR._id, SELLER_2]] };
  for (const Model of [Penginapan, Rental]) {
    t.mock.method(Model, "exists", async (filter) =>
      (owners[Model.modelName] || []).some(([id, owner]) => id === String(filter._id) && owner === String(filter.penyedia)) ? { _id: filter._id } : null
    );
  }
  t.mock.method(Penginapan, "findById", async () => ({ jumlahKamarTersedia: 1 }));
  fakeAccount(t, role);
  const call = await serve(t, "/x", express.Router().use("/transaksi", transactionRoutes));
  const decide = (who, path, body) =>
    call("PUT", `/transaksi/qris/${path}`, { token: who, body: { diunggah_at: UPLOADED.toISOString(), ...body } });
  return { store, call, decide };
}

const seller1 = () => tokenFor({ id: SELLER_1, role: "seller" });
const seller2 = () => tokenFor({ id: SELLER_2, role: "seller" });

describe("seller pemilik layanan", () => {
  test("menyetujui: lunas, tercatat siapa yang memutuskan, status menunggu hilang", async (t) => {
    const { store, decide } = await setup(t);
    const res = await decide(seller1(), `penginapan/${STAY}`, { aksi: "setujui" });

    assert.equal(res.status, 200);
    const saved = store.penginapan[0];
    assert.equal(saved.status_pembayaran, "paid");
    assert.equal(saved.qris.status, undefined);
    assert.equal(saved.qris.diputuskan_oleh, SELLER_1);
    assert.ok(saved.qris.diputuskan_at instanceof Date);
  });

  test("menolak harus beralasan, lalu pembeli boleh mengunggah ulang", async (t) => {
    const { store, decide } = await setup(t);
    assert.equal((await decide(seller1(), `penginapan/${STAY}`, { aksi: "tolak" })).status, 400);
    assert.equal(store.penginapan[0].qris.status, "menunggu");

    const res = await decide(seller1(), `penginapan/${STAY}`, { aksi: "tolak", alasan: "Nominal tidak sesuai" });

    assert.equal(res.status, 200);
    const saved = store.penginapan[0];
    assert.equal(saved.qris.status, "ditolak");
    assert.equal(saved.qris.alasan_tolak, "Nominal tidak sesuai");
    assert.equal(saved.status_pembayaran, "pending");
    assert.ok(saved.qris.batas_unggah_ulang > new Date());
    assert.equal(saved.qris.bukti_hash, undefined);
  });

  test("membatalkan harus beralasan dan membatalkan pesanan", async (t) => {
    const { store, decide } = await setup(t);
    assert.equal((await decide(seller1(), `penginapan/${STAY}`, { aksi: "batalkan" })).status, 400);
    const res = await decide(seller1(), `penginapan/${STAY}`, { aksi: "batalkan", alasan: "Tidak ada uang masuk" });
    assert.equal(res.status, 200);
    assert.equal(store.penginapan[0].status_pembayaran, "cancelled");
  });

  test("keputusan kedua atas bukti yang sama ditolak 409 dan tidak menimpa", async (t) => {
    const { store, decide } = await setup(t);
    await decide(seller1(), `penginapan/${STAY}`, { aksi: "setujui" });
    const again = await decide(seller1(), `penginapan/${STAY}`, { aksi: "batalkan", alasan: "salah klik" });

    assert.equal(again.status, 409);
    assert.equal(store.penginapan[0].status_pembayaran, "paid");
  });

  test("bukti yang sudah diganti pembeli sejak dibuka tidak bisa diputuskan dengan data lama", async (t) => {
    const { store, call } = await setup(t);
    const res = await call("PUT", `/transaksi/qris/penginapan/${STAY}`, {
      token: seller1(),
      body: { aksi: "setujui", diunggah_at: "2026-12-31T00:00:00.000Z" },
    });
    assert.equal(res.status, 409);
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
  });

  test("pesanan iPaymu, yang sudah lunas, atau yang sudah dibatalkan tidak bisa diputuskan manual", async (t) => {
    const seed = {
      penginapan: [
        stay(STAY, { metode_bayar: "ipaymu", qris: undefined }),
        stay(OTHER_STAY, { status_pembayaran: "paid", qris: { diunggah_at: UPLOADED } }),
      ],
      rental: [],
    };
    const { store, decide } = await setup(t, { seed });
    for (const id of [STAY, OTHER_STAY]) {
      const res = await decide(seller1(), `penginapan/${id}`, { aksi: "batalkan", alasan: "coba" });
      assert.equal(res.status, 409, id);
    }
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
    assert.equal(store.penginapan[1].status_pembayaran, "paid");
  });

  test("menyetujui jadwal yang sudah terisi pesanan lunas lain menandai pesanan untuk dicek admin", async (t) => {
    const seed = {
      penginapan: [stay(STAY), stay(OTHER_STAY, { status_pembayaran: "paid", qris: { diunggah_at: UPLOADED } })],
      rental: [],
    };
    const { store, decide } = await setup(t, { seed });
    const res = await decide(seller1(), `penginapan/${STAY}`, { aksi: "setujui" });
    assert.equal(res.status, 200);
    assert.match(store.penginapan[0].perlu_tinjauan, /bentrok/i);
  });
});

describe("batas akses", () => {
  test("seller lain: 404 dan pesanan tidak berubah", async (t) => {
    const { store, decide } = await setup(t);
    for (const aksi of [{ aksi: "setujui" }, { aksi: "tolak", alasan: "x" }, { aksi: "batalkan", alasan: "x" }]) {
      const res = await decide(seller2(), `penginapan/${STAY}`, aksi);
      assert.equal(res.status, 404, JSON.stringify(aksi));
    }
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
    assert.equal(store.penginapan[0].qris.status, "menunggu");
    assert.equal(store.penginapan[0].qris.diputuskan_oleh, undefined);
  });

  test("jenis yang salah atau id yang tidak ada tidak membuka pesanan seller lain", async (t) => {
    const { decide } = await setup(t);
    assert.equal((await decide(seller2(), `rental/${STAY}`, { aksi: "setujui" })).status, 404);
    assert.equal((await decide(seller1(), `penginapan/65f0000000000000000000ff`, { aksi: "setujui" })).status, 404);
    assert.equal((await decide(seller1(), `penginapan/bukan-id`, { aksi: "setujui" })).status, 400);
  });

  test("tanpa token 401; pembeli dan seller yang sudah dicabut 403", async (t) => {
    const { call, store } = await setup(t, { role: "buyer" });
    assert.equal((await call("PUT", `/transaksi/qris/penginapan/${STAY}`, { body: { aksi: "setujui" } })).status, 401);
    const res = await call("PUT", `/transaksi/qris/penginapan/${STAY}`, {
      token: tokenFor({ id: SELLER_1, role: "seller" }), // token lama, di database sudah pembeli
      body: { aksi: "setujui", diunggah_at: UPLOADED.toISOString() },
    });
    assert.equal(res.status, 403);
    assert.equal(store.penginapan[0].status_pembayaran, "pending");
  });

  test("admin bisa memutuskan pesanan siapa pun lewat rute yang sama", async (t) => {
    const { store, decide } = await setup(t, { role: "admin" });
    const admin = tokenFor({ id: ADMIN, role: "admin" });
    assert.equal((await decide(admin, `penginapan/${STAY}`, { aksi: "setujui" })).status, 200);
    assert.equal((await decide(admin, `rental/${RIDE}`, { aksi: "setujui" })).status, 200);
    assert.equal(store.penginapan[0].qris.diputuskan_oleh, ADMIN);
    assert.equal(store.rental[0].status_pembayaran, "paid");
  });
});

describe("bukti transfer", () => {
  test("hanya seller pemilik (dan admin) yang bisa membukanya", async (t) => {
    const { call } = await setup(t);
    const open = (token) => call("GET", `/transaksi/qris/penginapan/${STAY}/bukti`, { token });

    const owner = await open(seller1());
    assert.equal(owner.status, 302);
    assert.match(owner.location, /^https:\/\/api\.cloudinary\.com\//);
    assert.equal(owner.cacheControl, "no-store");
    assert.equal((await open(seller2())).status, 404);
    assert.equal((await open()).status, 401);
  });
});
