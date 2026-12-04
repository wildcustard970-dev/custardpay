const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..', '..');
const envFile = path.join(rootDir, '.env');
const trustProxyValue = process.env.TRUST_PROXY || '';
const trustProxy = trustProxyValue === 'true'
  ? true
  : /^\d+$/.test(trustProxyValue)
    ? Number(trustProxyValue)
    : trustProxyValue || false;

if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
}

module.exports = {
  rootDir,
  port: Number(process.env.PORT || 3001),
  jwtSecret: process.env.JWT_SECRET || 'change-this-jwt-secret-before-production',
  adminKey: process.env.ADMIN_KEY || '',
  adminUsername: process.env.ADMIN_USERNAME || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  impressionSecret: process.env.IMPRESSION_SECRET || 'change-this-impression-secret-before-production',
  dbFile: process.env.DB_FILE || path.join(rootDir, 'publisher-pay.sqlite'),
  trustProxy,
};
