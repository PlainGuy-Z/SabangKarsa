const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const cors = require("cors");
const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./swagger/swagger");
dotenv.config();

const ipaymu = require("./utils/ipaymu");
const authRoutes = require("./routes/authRoutes");
const rentalRoutes = require("./routes/rentalRoutes");
const bookingRentalRoutes = require("./routes/bookingRentalRoutes");
const penginapanRoutes = require("./routes/penginapanRoutes");
const bookingPenginapanRoutes = require("./routes/bookingPenginapanRoutes");
const tourGuideRoutes = require("./routes/tourGuideRoutes");
const bookingTourGuideRoutes = require("./routes/bookingTourGuideRoutes");
const bookingPaketRoutes = require("./routes/bookingPaketRoutes");
const paketRoutes = require("./routes/paketRoutes");
const verifikasiSellerRoutes = require("./routes/verifikasiSellerRoutes");
const tokenRoutes = require("./routes/tokenRoutes");
const paymentRoutes = require("./routes/paymentRoutes"); // NEW: Payment routes
const chatbotRoutes = require("./routes/chatbotRoutes");
const app = express();
// Jumlah proxy di depan server. Periksa lewat GET /api/admin/ip sebagai admin.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS) || 1);
const passport = require("passport");
require("./config/passport"); 
const utilsRoutes = require('./routes/utilsRoutes');
const { handleError } = require('./utils/errors');
const adminUserRoutes = require('./routes/adminUserRoutes');
const transactionRoutes = require('./routes/transactionRoutes');


// middleware
// ✅ PERBAIKAN
const helmet = require('helmet');
app.use(helmet());

const { isAllowedOrigin } = require('./middleware/security');
const corsOptions = {
  origin: function (origin, callback) {
    callback(null, !origin || isAllowedOrigin(origin));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};
app.use(cors(corsOptions));
const cookieParser = require('cookie-parser');
app.use(cookieParser());
app.use(express.json());
app.use(passport.initialize());

if (process.env.NODE_ENV !== 'production') {
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
}



const rateLimit = require('express-rate-limit');
const { skipGlobalLimit } = require('./middleware/security');

// Rate limiter global: 500 request per 15 menit per IP
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: { error: 'Terlalu banyak request, coba lagi nanti' },
  skip: skipGlobalLimit,
});

// Semua alamat: rute juga tersedia tanpa awalan /api.
app.use(globalLimiter);

const requireDatabase = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ error: "Database belum terhubung. Silakan coba lagi nanti." });
  }
  next();
};
app.use(['/api/auth/login', '/auth/login'], requireDatabase);

// routes (mendukung dengan & tanpa prefix /api)
app.use("/api/auth", authRoutes);
app.use("/auth", authRoutes);

app.use("/api/rental", rentalRoutes);
app.use("/rental", rentalRoutes);

app.use("/api/booking/rental", bookingRentalRoutes);
app.use("/booking/rental", bookingRentalRoutes);

app.use("/api/penginapan", penginapanRoutes);
app.use("/penginapan", penginapanRoutes);

app.use("/api/tourguides", tourGuideRoutes);
app.use("/tourguides", tourGuideRoutes);

app.use("/api/booking/tour-guide", bookingTourGuideRoutes);
app.use("/booking/tour-guide", bookingTourGuideRoutes);

app.use("/api/booking/penginapan", bookingPenginapanRoutes);
app.use("/booking/penginapan", bookingPenginapanRoutes);

app.use("/api/booking/paket", bookingPaketRoutes);
app.use("/booking/paket", bookingPaketRoutes);

app.use("/api/paket", paketRoutes);
app.use("/paket", paketRoutes);

app.use("/api/verifikasi", verifikasiSellerRoutes); 
app.use("/verifikasi", verifikasiSellerRoutes); 

app.use('/api', utilsRoutes);

app.use("/api/token", tokenRoutes);
app.use("/token", tokenRoutes);

app.use('/api/transaksi', transactionRoutes);
app.use('/transaksi', transactionRoutes);
app.use('/api/admin', adminUserRoutes);
app.use('/admin', adminUserRoutes);

app.use("/api/payments", paymentRoutes);
app.use("/payments", paymentRoutes);
app.use("/api/chatbot", chatbotRoutes);



// root endpoint
app.get("/", (req, res) => {
  res.send("API is running...");
});


app.get("/health", (req, res) => {
  res.status(200).json({
    status: mongoose.connection.readyState === 1 ? "ok" : "degraded",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    message: "SabangKarsa API is running"
  });
});


// Global error handler
app.use(handleError);

const PORT = process.env.PORT || 3001;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
  if (ipaymu.isSandbox()) {
    console.warn("⚠️ iPaymu SANDBOX aktif: pesanan bisa tampil lunas tanpa uang sungguhan.");
  }
});

const { startReconciler } = require("./utils/reconcile");

const connectMongo = async () => {
  try {
    const dns = require('dns');
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log("MongoDB connected");
    startReconciler();
  } catch (err) {
    console.error("MongoDB connection error:", err);
    const retry = setTimeout(connectMongo, 15000);
    retry.unref();
  }
};

connectMongo();



