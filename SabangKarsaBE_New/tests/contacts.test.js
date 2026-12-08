// Kontak penjual hanya untuk yang sudah masuk; sebelumnya cuma disamarkan di tampilan.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { tokenFor, serve } = require("./helpers");

const Penginapan = require("../models/Penginapan");
const Rental = require("../models/Rental");
const TourGuide = require("../models/TourGuide");
const PaketWisata = require("../models/PaketWisata");

const PENYEDIA = "65f0000000000000000000ee";
const ID = "65f0000000000000000000aa";

const LISTINGS = [
  {
    jenis: "penginapan",
    Model: Penginapan,
    routes: "../routes/penginapanRoutes",
    data: { nama: "Villa", no_telepon: "081111111111", email: "villa@kontak.test" },
    rahasia: ["no_telepon", "email"],
  },
  {
    jenis: "rental",
    Model: Rental,
    routes: "../routes/rentalRoutes",
    data: { name: "Motor", no_telepon: "082222222222" },
    rahasia: ["no_telepon"],
  },
  {
    jenis: "pemandu",
    Model: TourGuide,
    routes: "../routes/tourGuideRoutes",
    data: { name: "Pemandu", no_hp: "083333333333", instagram: "pemandu.sabang" },
    rahasia: ["no_hp"],
  },
];

// Meniru query mongoose, termasuk kolom akun yang diminta lewat populate.
function fakeListing(t, Model, data) {
  const asked = [];
  const doc = () => new Model({ _id: ID, penyedia: PENYEDIA, ...data });
  const query = (result) => ({
    populate: async (path, fields) => {
      asked.push(fields);
      return result;
    },
  });
  t.mock.method(Model, "find", () => query([doc()]));
  t.mock.method(Model, "findById", () => query(doc()));
  return asked;
}

async function read(t, { Model, routes, data }, options) {
  const asked = fakeListing(t, Model, data);
  const call = await serve(t, "/item", require(routes));
  const list = await call("GET", "/", options);
  const one = await call("GET", `/${ID}`, options);
  assert.equal(list.status, 200);
  assert.equal(one.status, 200);
  return { entries: [list.body[0], one.body], asked };
}

for (const listing of LISTINGS) {
  test(`pengunjung tidak menerima kontak ${listing.jenis}`, async (t) => {
    const { entries } = await read(t, listing);

    for (const entry of entries) {
      for (const field of listing.rahasia) assert.equal(entry[field], undefined, field);
      assert.equal(entry.kontakDisembunyikan, true);
      assert.equal(entry._id, ID);
    }
  });

  test(`token palsu tetap dianggap pengunjung untuk ${listing.jenis}`, async (t) => {
    const { entries } = await read(t, listing, { token: "bukan-token" });

    for (const field of listing.rahasia) assert.equal(entries[0][field], undefined, field);
  });

  test(`pengguna yang masuk menerima kontak ${listing.jenis}`, async (t) => {
    const { entries } = await read(t, listing, { token: tokenFor() });

    for (const entry of entries) {
      for (const field of listing.rahasia) assert.equal(entry[field], listing.data[field], field);
      assert.equal(entry.kontakDisembunyikan, undefined);
    }
  });
}

test("instagram pemandu tetap terlihat pengunjung", async (t) => {
  const { entries } = await read(t, LISTINGS[2]);

  assert.equal(entries[0].instagram, "pemandu.sabang");
});

test("email akun penjual tidak pernah diminta untuk daftar publik", async (t) => {
  const paket = { jenis: "paket", Model: PaketWisata, routes: "../routes/paketRoutes", data: { nama: "Snorkel" } };

  for (const listing of [...LISTINGS, paket]) {
    const { asked } = await read(t, listing, { token: tokenFor() });

    assert.deepEqual(asked, ["name", "name"], listing.jenis);
  }
});

test("jawaban yang berbeda per orang tidak boleh disimpan perantara", async (t) => {
  fakeListing(t, Rental, LISTINGS[1].data);
  const call = await serve(t, "/item", require("../routes/rentalRoutes"));

  const res = await call("GET", "/", { token: tokenFor() });

  assert.equal(res.cacheControl, "private, no-store");
});
