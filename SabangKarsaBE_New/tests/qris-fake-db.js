// Database tiruan untuk tiga koleksi pesanan, cukup untuk alur unggah dan verifikasi.
const Booking = require("../models/Booking");
const BookingRental = require("../models/BookingRental");
const BookingTourGuide = require("../models/BookingTourGuide");
const PengaturanPembayaran = require("../models/PengaturanPembayaran");

const MODELS = { penginapan: Booking, rental: BookingRental, tourGuide: BookingTourGuide };

const read = (doc, path) => path.split(".").reduce((value, key) => value?.[key], doc);
const same = (a, b) => {
  if (a instanceof Date || b instanceof Date) return Number(new Date(a)) === Number(new Date(b));
  return String(a?._id ?? a) === String(b?._id ?? b);
};

function matches(doc, filter) {
  return Object.entries(filter).every(([key, rule]) => {
    if (key === "$or") return rule.some((clause) => matches(doc, clause));
    if (key === "$nor") return !rule.some((clause) => matches(doc, clause));
    const value = read(doc, key) ?? null;
    if (rule === null) return value === null;
    if (typeof rule !== "object" || rule instanceof Date || rule.constructor?.name === "ObjectId" || rule._id) {
      return value !== null && same(value, rule);
    }
    return Object.entries(rule).every(([op, expected]) => {
      if (op === "$ne") return !(expected === null ? value === null : value !== null && same(value, expected));
      if (op === "$in") return expected.some((item) => (item === null ? value === null : value !== null && same(value, item)));
      if (value === null) return false;
      if (op === "$gte") return value >= expected;
      if (op === "$gt") return value > expected;
      if (op === "$lte") return value <= expected;
      if (op === "$lt") return value < expected;
      throw new Error(`operator ${op} belum didukung`);
    });
  });
}

function write(doc, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  const target = keys.reduce((node, key) => (node[key] ??= {}), doc);
  if (value === undefined) delete target[last];
  else target[last] = value;
}

// Pengganti Query mongoose: bisa di-await, dan menerima select/populate/lean.
function query(result) {
  const chain = {
    select: () => chain,
    populate: () => chain,
    sort: () => chain,
    lean: () => chain,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

function fakeOrders(t, seed = {}, settings = null) {
  const store = { penginapan: [], rental: [], tourGuide: [], ...seed };
  store.settings = settings;

  for (const [kind, Model] of Object.entries(MODELS)) {
    const list = () => store[kind];
    t.mock.method(Model, "findById", (id) => query(list().find((doc) => same(doc._id, id)) || null));
    t.mock.method(Model, "find", (filter) => query(list().filter((doc) => matches(doc, filter))));
    t.mock.method(Model, "exists", (filter) => query(list().find((doc) => matches(doc, filter)) || null));
    t.mock.method(Model, "countDocuments", (filter) => query(list().filter((doc) => matches(doc, filter)).length));
    t.mock.method(Model, "updateOne", async (filter, update) => {
      const doc = list().find((item) => matches(item, filter));
      if (!doc) return { matchedCount: 0, modifiedCount: 0 };
      const { $set = {}, $unset = {}, ...plain } = update;
      for (const [path, value] of Object.entries({ ...plain, ...$set })) write(doc, path, value);
      for (const path of Object.keys($unset)) write(doc, path, undefined);
      return { matchedCount: 1, modifiedCount: 1 };
    });
  }

  t.mock.method(PengaturanPembayaran, "findById", async () => store.settings);
  t.mock.method(PengaturanPembayaran, "findByIdAndUpdate", async (id, update) => {
    store.settings = { _id: id, ...store.settings, ...update, updatedAt: new Date() };
    return store.settings;
  });
  return store;
}

module.exports = { fakeOrders, matches };
