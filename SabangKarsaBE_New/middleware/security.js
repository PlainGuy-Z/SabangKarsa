// Origin yang boleh memanggil API lintas domain.
const PRODUCTION_ORIGINS = ["https://sabangkarsa.com", "https://www.sabangkarsa.com"];
const normalize = (origin) => String(origin).trim().replace(/\/+$/, "");

function isAllowedOrigin(origin) {
  const allowed = [
    ...PRODUCTION_ORIGINS,
    ...(process.env.NODE_ENV === "production" ? [] : ["http://localhost:5173"]),
    ...(process.env.CORS_ORIGIN || "").split(","),
    process.env.FRONTEND_URL || "",
  ]
    .map(normalize)
    .filter(Boolean);
  return Boolean(origin) && allowed.includes(normalize(origin));
}

module.exports = { isAllowedOrigin };
