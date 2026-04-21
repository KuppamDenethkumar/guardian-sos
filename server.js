require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const rateLimit = require('express-rate-limit');

const authRoutes  = require('./routes/auth');
const userRoutes  = require('./routes/users');
const alertRoutes = require('./routes/alerts');
const adminRoutes = require('./routes/admin');

const app = express();

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200 });
const sosLimiter = rateLimit({ windowMs: 60 * 1000, max: 10 });

app.use(cors());
app.use(express.json());
app.use(limiter);
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth',   authRoutes);
app.use('/api/users',  userRoutes);
app.use('/api/alerts', sosLimiter, alertRoutes);
app.use('/api/admin',  adminRoutes);

app.get('/api/health', (_, res) => res.json({ status: 'ok', app: 'Guardian SOS v2' }));

// Serve HTML pages
const pages = ['dashboard','profile','history','admin'];
pages.forEach(p => app.get(`/${p}`, (_, res) => res.sendFile(path.join(__dirname, 'public', `${p}.html`))));
app.get('/', (_, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

// Only call listen() when run directly (not in serverless)
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`\n🛡️  GUARDIAN SOS v2 — http://localhost:${PORT}\n`);
  });
}

module.exports = app;
