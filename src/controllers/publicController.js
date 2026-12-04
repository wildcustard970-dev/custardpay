const path = require('path');
const { rootDir } = require('../config/env');
const prisma = require('../config/prisma');

function health(_req, res) {
  res.json({ ok: true });
}

async function readiness(_req, res) {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.json({ ok: true, database: 'ready' });
  } catch (error) {
    console.error('Database readiness check failed:', error.message);
    return res.status(503).json({ ok: false, database: 'unavailable' });
  }
}

async function announcements(_req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const announcements = await prisma.siteAnnouncement.findMany({
    where: { status: 'published' },
    select: { id: true, title: true, message: true, createdAt: true, updatedAt: true },
    orderBy: { updatedAt: 'desc' },
    take: 10,
  });
  res.json({ announcements });
}

function operatorPage(_req, res) {
  res.sendFile(path.join(rootDir, 'website', 'admin.html'));
}

function privacyPage(_req, res) {
  res.sendFile(path.join(rootDir, 'website', 'privacy.html'));
}

function licensePage(_req, res) {
  res.sendFile(path.join(rootDir, 'website', 'license.html'));
}

function publisherManagementPage(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!req.hasAdminSession) return res.redirect('/admin');
  res.sendFile(path.join(rootDir, 'website', 'management.html'));
}

module.exports = {
  health, readiness, announcements, operatorPage, privacyPage, licensePage, publisherManagementPage,
};
