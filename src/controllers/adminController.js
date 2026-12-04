const crypto = require('crypto');
const env = require('../config/env');
const prisma = require('../config/prisma');
const admin = require('../middleware/adminAuth');

const loginWindow = 15 * 1000;

function createSession(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!env.adminUsername || env.adminPassword.length < 14) {
    return res.status(503).json({ error: 'Configure ADMIN_USERNAME and an ADMIN_PASSWORD of at least 14 characters on the server.' });
  }
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const attempts = admin.failedLogins.get(ip);
  if (attempts && now - attempts.startedAt < loginWindow && attempts.count >= 5) {
    return res.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 seconds.' });
  }
  const username = String(req.body.username || '');
  const password = String(req.body.password || '');
  if (username.length > 200 || password.length > 512
      || !admin.safeEqual(username, env.adminUsername)
      || !admin.safeEqual(password, env.adminPassword)) {
    const active = attempts && now - attempts.startedAt < loginWindow ? attempts : { startedAt: now, count: 0 };
    active.count += 1;
    admin.failedLogins.set(ip, active);
    return res.status(401).json({ error: 'Invalid administrator username or password.' });
  }
  admin.failedLogins.delete(ip);
  const sessionId = crypto.randomBytes(32).toString('hex');
  admin.sessions.set(sessionId, now + admin.sessionTtl);
  admin.setSessionCookie(res, sessionId, admin.sessionTtl / 1000);
  res.json({ ok: true });
}

function getSession(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!admin.hasAdminSession(req)) return res.status(401).json({ error: 'Admin authentication required.' });
  res.json({ authenticated: true });
}

function deleteSession(req, res) {
  admin.sessions.delete(admin.getSessionId(req));
  admin.setSessionCookie(res, '', 0);
  res.status(204).end();
}

async function users(req, res) {
  const search = String(req.query.search || '').trim();
  if (search.length > 100) return res.status(400).json({ error: 'Search must be 100 characters or fewer.' });
  const rows = await prisma.user.findMany({
    where: search ? {
      OR: [
        { email: { contains: search } },
        { fullName: { contains: search } },
      ],
    } : undefined,
    select: { id: true, email: true, fullName: true, status: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({ users: rows });
}

async function getUser(req, res) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(404).json({ error: 'User not found.' });
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true, email: true, fullName: true, phone: true, region: true,
      website: true, bio: true, status: true, createdAt: true,
    },
  });
  if (!user) return res.status(404).json({ error: 'User not found.' });
  res.json({ user });
}

async function setUserStatus(req, res) {
  const id = Number(req.params.id);
  const status = String(req.body.status || '');
  if (!Number.isSafeInteger(id) || id < 1) return res.status(404).json({ error: 'User not found.' });
  if (!['active', 'suspended'].includes(status)) return res.status(400).json({ error: 'User status must be active or suspended.' });
  const result = await prisma.user.updateMany({ where: { id }, data: { status } });
  if (!result.count) return res.status(404).json({ error: 'User not found.' });
  res.json({ ok: true, status });
}

async function announcements(_req, res) {
  const rows = await prisma.siteAnnouncement.findMany({
    select: { id: true, title: true, message: true, status: true, createdAt: true, updatedAt: true },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });
  res.json({ announcements: rows });
}

async function createAnnouncement(req, res) {
  const title = String(req.body.title || '').trim();
  const message = String(req.body.message || '').trim();
  if (title.length < 3 || title.length > 100) return res.status(400).json({ error: 'Announcement title must be between 3 and 100 characters.' });
  if (message.length < 10 || message.length > 1500) return res.status(400).json({ error: 'Announcement message must be between 10 and 1500 characters.' });
  const now = new Date().toISOString();
  const announcement = await prisma.siteAnnouncement.create({
    data: {
      id: `announcement_${crypto.randomUUID()}`,
      title,
      message,
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    },
  });
  res.status(201).json({ announcement });
}

async function updateAnnouncement(req, res) {
  const title = String(req.body.title || '').trim();
  const message = String(req.body.message || '').trim();
  if (title.length < 3 || title.length > 100) return res.status(400).json({ error: 'Announcement title must be between 3 and 100 characters.' });
  if (message.length < 10 || message.length > 1500) return res.status(400).json({ error: 'Announcement message must be between 10 and 1500 characters.' });
  try {
    const announcement = await prisma.siteAnnouncement.update({
      where: { id: req.params.id },
      data: { title, message, updatedAt: new Date().toISOString() },
    });
    res.json({ announcement });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Announcement not found.' });
    throw error;
  }
}

async function setAnnouncementStatus(req, res) {
  const status = String(req.body.status || '');
  if (!['draft', 'published'].includes(status)) return res.status(400).json({ error: 'Announcement status must be draft or published.' });
  const result = await prisma.siteAnnouncement.updateMany({
    where: { id: req.params.id },
    data: { status, updatedAt: new Date().toISOString() },
  });
  if (!result.count) return res.status(404).json({ error: 'Announcement not found.' });
  res.json({ ok: true, status });
}

async function deleteAnnouncement(req, res) {
  const result = await prisma.siteAnnouncement.deleteMany({ where: { id: req.params.id } });
  if (!result.count) return res.status(404).json({ error: 'Announcement not found.' });
  res.status(204).end();
}

async function support(_req, res) {
  const rows = await prisma.supportMessage.findMany({
    include: { user: { select: { email: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json({
    inquiries: rows.map(({ user, ...inquiry }) => ({ ...inquiry, email: user.email })),
  });
}

async function reviewSupport(req, res) {
  const status = String(req.body.status || '');
  if (!['open', 'resolved'].includes(status)) return res.status(400).json({ error: 'Support status must be open or resolved.' });
  const result = await prisma.supportMessage.updateMany({ where: { id: req.params.id }, data: { status } });
  if (!result.count) return res.status(404).json({ error: 'Support inquiry not found.' });
  res.json({ ok: true });
}

async function payouts(_req, res) {
  const rows = await prisma.payoutRequest.findMany({
    include: { user: { select: { email: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({
    payouts: rows.map(({ user, ...payout }) => ({ ...payout, email: user.email })),
  });
}

async function placements(_req, res) {
  const rows = await prisma.placement.findMany({
    include: { user: { select: { email: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({
    placements: rows.map(({ user, ...placement }) => ({ ...placement, email: user.email })),
  });
}

async function reviewPlacement(req, res) {
  const status = String(req.body.status || '');
  if (!['draft', 'pending-review', 'verified', 'rejected'].includes(status)) return res.status(400).json({ error: 'Invalid placement status.' });
  const result = await prisma.placement.updateMany({ where: { id: req.params.id }, data: { status } });
  if (!result.count) return res.status(404).json({ error: 'Placement not found.' });
  res.json({ ok: true });
}

async function reviewPayout(req, res) {
  const status = String(req.body.status || '');
  if (!['approved', 'rejected', 'paid'].includes(status)) return res.status(400).json({ error: 'Status must be approved, rejected, or paid.' });
  const result = await prisma.payoutRequest.updateMany({
    where: { id: req.params.id },
    data: { status, reviewedAt: new Date().toISOString() },
  });
  if (!result.count) return res.status(404).json({ error: 'Payout request not found.' });
  res.json({ ok: true });
}

module.exports = {
  createSession, getSession, deleteSession, users, getUser, setUserStatus,
  announcements, createAnnouncement, updateAnnouncement, setAnnouncementStatus,
  deleteAnnouncement, support, reviewSupport, payouts, placements, reviewPlacement, reviewPayout,
};
