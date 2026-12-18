const express = require('express');
const path = require('path');
const dotenv = require('dotenv');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

dotenv.config();

const { isSupabaseConfigured, requestTokenStore } = require('./config/supabase');
const errorHandler = require('./middleware/errorHandler');
const { startCronJobs } = require('./services/cronJobs');

const app = express();

// Security & Logging Middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}
app.use(
  cors({
    origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Bind incoming Bearer JWT to AsyncLocalStorage for RLS-scoped Supabase fallback
app.use((req, res, next) => {
  const auth = req.headers.authorization;
  const token = auth && auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  requestTokenStore.run(token, () => next());
});

// Global API rate limit
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please slow down.' },
});
app.use('/api', apiLimiter);

// Serve local upload fallback cleanly when Supabase Storage isn't configured
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/menu', require('./routes/menu'));
app.use('/api/recipes', require('./routes/recipes'));
app.use('/api/inventory', require('./routes/inventory'));
app.use('/api/slots', require('./routes/slots'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/subscriptions', require('./routes/subscriptions'));
app.use('/api/kitchen', require('./routes/kitchen'));
app.use('/api/coupons', require('./routes/coupons'));
app.use('/api/reviews', require('./routes/reviews'));
app.use('/api/support', require('./routes/support'));
app.use('/api/addresses', require('./routes/addresses'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/admin', require('./routes/admin'));

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    brand: 'Salads by Selva — Eat Well • Live Better',
    kitchen: 'Madipakkam, Chennai',
    database: isSupabaseConfigured ? 'supabase-connected' : 'supabase-not-configured',
    timestamp: new Date().toISOString(),
  });
});

// 404 fallback
app.use('/api/*', (req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.originalUrl} not found` });
});

app.use(errorHandler);

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  startCronJobs();
  app.listen(PORT, () => {
    console.log(`\n🥗 Salads by Selva API running on port ${PORT}`);
    console.log(`📍 Kitchen: Madipakkam, Chennai`);
    console.log(`🗄️  Supabase: ${isSupabaseConfigured ? 'Configured' : 'Awaiting SUPABASE_URL & keys in server/.env'}`);
    console.log(`🏥 Health: http://localhost:${PORT}/api/health\n`);
  });
}

module.exports = app;
