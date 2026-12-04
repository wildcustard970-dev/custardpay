const crypto = require('crypto');
const prisma = require('../config/prisma');
const { impressionSecret } = require('../config/env');

const recentImpressions = new Map();

function signImpression(eventId, placementId, userId) {
  return crypto.createHmac('sha256', impressionSecret)
    .update(`${eventId}:${placementId}:${userId}`)
    .digest('hex');
}

async function supportMessages(req, res) {
  const inquiries = await prisma.supportMessage.findMany({
    where: { userId: req.userId },
    select: { id: true, subject: true, message: true, status: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
  res.json({ inquiries });
}

async function createSupportMessage(req, res) {
  const subject = String(req.body.subject || '').trim();
  const message = String(req.body.message || '').trim();
  if (subject.length < 3 || subject.length > 120) return res.status(400).json({ error: 'Subject must be between 3 and 120 characters.' });
  if (message.length < 10 || message.length > 2000) return res.status(400).json({ error: 'Message must be between 10 and 2000 characters.' });
  const inquiry = await prisma.supportMessage.create({
    data: {
      id: `support_${crypto.randomUUID()}`,
      userId: req.userId,
      subject,
      message,
      status: 'open',
      createdAt: new Date().toISOString(),
    },
    select: { id: true, subject: true, message: true, status: true, createdAt: true },
  });
  res.status(201).json({ inquiry });
}

async function chat(req, res) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'The web-connected assistant is not configured. Set OPENAI_API_KEY on the server.' });
  if (!Array.isArray(req.body.messages) || req.body.messages.length < 1 || req.body.messages.length > 12) {
    return res.status(400).json({ error: 'Send between 1 and 12 chat messages.' });
  }
  const messages = [];
  for (const item of req.body.messages) {
    const role = item && item.role;
    const content = typeof (item && item.content) === 'string' ? item.content.trim() : '';
    if (!['user', 'assistant'].includes(role) || !content || content.length > 2000) {
      return res.status(400).json({ error: 'Each chat message must be from the user or assistant and no longer than 2000 characters.' });
    }
    messages.push({ role, content });
  }
  if (messages[messages.length - 1].role !== 'user') return res.status(400).json({ error: 'The latest chat message must be from the user.' });
  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-6.2-astra',
        tools: [{ type: 'web_search', search_context_size: 'medium' }],
        input: [
          { role: 'system', content: 'You are the Custardpay support assistant. Be clear, calm, and helpful. Answer Custardpay questions using the product context in the conversation, and use web search for current general information. Never ask for passwords, login codes, or payment credentials. Clearly distinguish verified facts from guidance.' },
          ...messages,
        ],
      }),
    });
    const data = await response.json();
    if (!response.ok) return res.status(502).json({ error: 'The assistant could not complete that request. Please try again later.' });
    const output = Array.isArray(data.output) ? data.output : [];
    const text = output.filter((item) => item.type === 'message')
      .flatMap((item) => Array.isArray(item.content) ? item.content : [])
      .filter((item) => item.type === 'output_text' && typeof item.text === 'string')
      .map((item) => item.text).join('\n').trim();
    if (!text) return res.status(502).json({ error: 'The assistant returned an empty response. Please try again.' });
    const citations = output.filter((item) => item.type === 'message')
      .flatMap((item) => Array.isArray(item.content) ? item.content : [])
      .flatMap((item) => Array.isArray(item.annotations) ? item.annotations : [])
      .filter((item) => item.type === 'url_citation' && typeof item.url === 'string' && /^https:\/\//i.test(item.url))
      .map((item) => ({ title: item.title || item.url, url: item.url }));
    res.json({ reply: text, citations: [...new Map(citations.map((item) => [item.url, item])).values()] });
  } catch (error) {
    console.error('OpenAI Responses API request failed:', error.message);
    res.status(502).json({ error: 'The assistant is temporarily unavailable. Please try again.' });
  }
}

function chatStatus(_req, res) {
  res.json({ configured: Boolean(process.env.OPENAI_API_KEY) });
}

async function placements(req, res) {
  const rows = await prisma.placement.findMany({
    where: { userId: req.userId },
    select: { id: true, name: true, format: true, adUnitId: true, status: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ placements: rows });
}

async function createPlacement(req, res) {
  const name = String(req.body.name || '').trim();
  const format = String(req.body.format || 'Banner').trim();
  const adUnitId = String(req.body.adUnitId || '').trim();
  if (!name) return res.status(400).json({ error: 'Placement name is required.' });
  const status = adUnitId ? 'pending-review' : 'draft';
  const placement = await prisma.placement.create({
    data: {
      id: `placement_${crypto.randomBytes(12).toString('hex')}`,
      userId: req.userId,
      name,
      format,
      adUnitId,
      status,
      createdAt: new Date().toISOString(),
    },
    select: { id: true, name: true, format: true, adUnitId: true, status: true },
  });
  res.status(201).json({ placement });
}

async function signPlacement(req, res) {
  const eventId = String(req.body.eventId || '').trim();
  const placementId = String(req.body.placementId || '').trim();
  const placement = await prisma.placement.findFirst({
    where: { id: placementId, userId: req.userId },
    select: { id: true },
  });
  if (!eventId || !placement) return res.status(400).json({ error: 'Invalid placement or event.' });
  res.json({ signature: signImpression(eventId, placementId, req.userId) });
}

async function recordImpressionBatch(req, res) {
  const placementId = String(req.body.placementId || '').trim();
  const count = Math.min(1000, Math.max(1, Number(req.body.count || 0)));
  const deviceId = String(req.body.deviceId || 'demo-device').trim();
  const eventId = `batch_${crypto.randomUUID()}`;
  const placement = await prisma.placement.findFirst({
    where: { id: placementId, userId: req.userId },
    select: { id: true, status: true },
  });
  if (!placement) return res.status(400).json({ error: 'Invalid placement.' });
  if (placement.status !== 'verified') {
    return res.status(403).json({ error: 'The placement must be verified before it can record earnings.' });
  }
  const key = `${req.userId}:${deviceId}`;
  const now = Date.now();
  const events = (recentImpressions.get(key) || []).filter((time) => now - time < 60_000);
  if (events.length >= 100) return res.status(429).json({ error: 'Impression rate limit exceeded.' });
  events.push(now);
  recentImpressions.set(key, events);
  await prisma.impression.create({
    data: {
      id: eventId,
      userId: req.userId,
      placementId,
      deviceId: crypto.createHash('sha256').update(deviceId).digest('hex'),
      source: 'admob_verified',
      verified: true,
      amountCents: count * 25,
      receivedAt: new Date().toISOString(),
    },
  });
  res.status(201).json({
    accepted: true,
    verified: true,
    count,
    signature: signImpression(eventId, placementId, req.userId),
  });
}

async function recordImpression(req, res) {
  const eventId = String(req.body.eventId || '').trim();
  const placementId = String(req.body.placementId || '').trim();
  const deviceId = String(req.body.deviceId || '').trim();
  const signature = String(req.body.signature || '').trim();
  const source = String(req.body.source || 'admob').trim();
  const placement = await prisma.placement.findFirst({
    where: { id: placementId, userId: req.userId },
    select: { id: true },
  });
  if (!eventId || !deviceId || !placement) return res.status(400).json({ error: 'Invalid verified-impression event.' });
  if (signature !== signImpression(eventId, placementId, req.userId)) return res.status(403).json({ error: 'Invalid impression signature.' });
  const existing = await prisma.impression.findUnique({ where: { id: eventId }, select: { id: true } });
  if (existing) return res.status(409).json({ error: 'Duplicate impression.' });
  const key = `${req.userId}:${deviceId}`;
  const now = Date.now();
  const events = (recentImpressions.get(key) || []).filter((time) => now - time < 60_000);
  if (events.length >= 100) return res.status(429).json({ error: 'Impression rate limit exceeded.' });
  events.push(now);
  recentImpressions.set(key, events);
  try {
    await prisma.impression.create({
      data: {
        id: eventId,
        userId: req.userId,
        placementId,
        deviceId: crypto.createHash('sha256').update(deviceId).digest('hex'),
        source,
        verified: true,
        amountCents: 25,
        receivedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Duplicate impression.' });
    throw error;
  }
  res.status(201).json({ accepted: true, verified: true });
}

async function earnings(req, res) {
  const [totals, requested, verifiedImpressions] = await Promise.all([
    prisma.impression.aggregate({
      where: { userId: req.userId, verified: true },
      _sum: { amountCents: true },
    }),
    prisma.payoutRequest.aggregate({
      where: { userId: req.userId, status: { not: 'rejected' } },
      _sum: { amountCents: true },
    }),
    prisma.impression.count({ where: { userId: req.userId, verified: true } }),
  ]);
  const gross = totals._sum.amountCents || 0;
  const pendingOrPaid = requested._sum.amountCents || 0;
  res.json({
    verifiedImpressions,
    grossCents: gross,
    availableCents: Math.max(0, gross - pendingOrPaid),
  });
}

async function createPayout(req, res) {
  const [earningsRow, requested] = await Promise.all([
    prisma.impression.aggregate({
      where: { userId: req.userId, verified: true },
      _sum: { amountCents: true },
    }),
    prisma.payoutRequest.aggregate({
      where: { userId: req.userId, status: { not: 'rejected' } },
      _sum: { amountCents: true },
    }),
  ]);
  const available = Math.max(0, (earningsRow._sum.amountCents || 0) - (requested._sum.amountCents || 0));
  if (available < 2500) return res.status(400).json({ error: 'The $25.00 review threshold has not been reached.' });
  const createdAt = new Date().toISOString();
  const payout = await prisma.payoutRequest.create({
    data: {
      id: `payout_${crypto.randomUUID()}`,
      userId: req.userId,
      amountCents: available,
      status: 'pending',
      payoutMethod: 'manual',
      createdAt,
    },
    select: { id: true, amountCents: true, status: true, payoutMethod: true, createdAt: true },
  });
  res.status(201).json({ payout });
}

async function payouts(req, res) {
  const rows = await prisma.payoutRequest.findMany({
    where: { userId: req.userId },
    select: {
      id: true, amountCents: true, status: true, payoutMethod: true,
      createdAt: true, reviewedAt: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ payouts: rows });
}

module.exports = {
  supportMessages, createSupportMessage, chat, chatStatus, placements, createPlacement,
  signPlacement, recordImpressionBatch, recordImpression, earnings, createPayout, payouts,
};
