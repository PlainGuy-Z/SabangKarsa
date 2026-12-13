// Daftar dipotong per halaman hanya bila diminta lewat ?page=, sehingga klien lama tetap jalan.
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const MAX_PAGE = 100000;
const MAX_SEARCH = 100;
const NEWEST = { createdAt: -1, _id: -1 };

// Parameter query bisa berupa larik atau objek, jadi hanya teks yang dibaca.
const toInt = (value) => (typeof value === "string" ? Number.parseInt(value, 10) : NaN);
const clamp = (value, max) => Math.min(Math.max(value, 1), max);

function parsePaging(query) {
  if (query.page === undefined) return null;
  const page = clamp(toInt(query.page) || 1, MAX_PAGE);
  const limit = clamp(toInt(query.limit) || DEFAULT_LIMIT, MAX_LIMIT);
  return { page, limit, skip: (page - 1) * limit };
}

const pageResult = (data, { page, limit }, total) => ({
  data,
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

// Masukan pengguna di-escape agar tidak bisa menjadi pola yang berat atau menyesatkan.
function searchPattern(value) {
  if (typeof value !== "string") return null;
  const text = value.trim().slice(0, MAX_SEARCH);
  if (!text) return null;
  return new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}

// Pesanan bisa disaring menurut status pembayaran; nilai di luar daftar diabaikan.
function orderFilter(Model, query, base) {
  const statuses = Model.schema.path("status_pembayaran").enumValues;
  return statuses.includes(query.status) ? { ...base, status_pembayaran: query.status } : base;
}

async function paginate(Model, filter, paging, { sort = NEWEST, populate, collation, select } = {}) {
  const query = Model.find(filter).sort(sort).skip(paging.skip).limit(paging.limit);
  if (select) query.select(select);
  if (populate) query.populate(populate);
  if (collation) query.collation(collation);
  const [data, total] = await Promise.all([query, Model.countDocuments(filter)]);
  return pageResult(data, paging, total);
}

module.exports = { NEWEST, parsePaging, pageResult, searchPattern, orderFilter, paginate };
