// Katalog dan daftar layanan milik penjual: cari, filter, urut, dan bagi per halaman.
const { NEWEST, searchPattern, paginate } = require("./pagination");
const { sendListingPage } = require("./listing-response");

function sortOptions(sort, { nameField, priceField, ratingField }) {
  if (sort === "name") {
    // Tanpa collation, huruf kecil terurut setelah semua huruf besar.
    return { sort: { [nameField]: 1, _id: 1 }, collation: { locale: "id", strength: 2 } };
  }
  if (sort === "price-low") return { sort: { [priceField]: 1, _id: 1 } };
  if (sort === "price-high") return { sort: { [priceField]: -1, _id: 1 } };
  if (sort === "rating" && ratingField) return { sort: { [ratingField]: -1, _id: 1 } };
  return { sort: NEWEST };
}

async function listPage(req, res, paging, Model, options) {
  const { searchFields, typeField, contacts } = options;
  const filter = {};

  if (req.query.mine === "1") {
    if (!req.user) return res.status(401).json({ error: "Silakan masuk terlebih dahulu" });
    filter.penyedia = req.user.id;
  }

  const pattern = searchPattern(req.query.q);
  if (pattern) filter.$or = searchFields.map((field) => ({ [field]: pattern }));

  if (typeField && Model.schema.path(typeField).enumValues.includes(req.query.type)) {
    filter[typeField] = req.query.type;
  }

  const result = await paginate(Model, filter, paging, {
    ...sortOptions(req.query.sort, options),
    populate: { path: "penyedia", select: "name" },
  });
  sendListingPage(req, res, result, contacts);
}

module.exports = { listPage };
