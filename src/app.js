const path = require('path');
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const { rootDir, trustProxy } = require('./config/env');
const publicRoutes = require('./routes/publicRoutes');
const authRoutes = require('./routes/authRoutes');
const adminRoutes = require('./routes/adminRoutes');
const publisherRoutes = require('./routes/publisherRoutes');

const app = express();
app.set('trust proxy', trustProxy);
app.use(cors());
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(rootDir, 'website')));
app.use(publicRoutes);
app.use(authRoutes);
app.use(adminRoutes);
app.use(publisherRoutes);

app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error && error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body.' });
  }
  if (error && error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  console.error(error);
  return res.status(500).json({ error: 'Internal server error.' });
});

module.exports = app;
