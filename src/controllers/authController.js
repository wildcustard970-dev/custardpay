const bcrypt = require('bcryptjs');
const prisma = require('../config/prisma');
const { userFromRow, signToken, findByEmail, createUser } = require('../services/userService');

async function register(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (password.length < 10) return res.status(400).json({ error: 'Password must be at least 10 characters.' });
  if (await findByEmail(email)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  const user = await createUser(email, password, req.body);
  if (!user) return res.status(409).json({ error: 'An account with this email already exists.' });
  res.status(201).json({ token: signToken(user.id), user: userFromRow(user) });
}

async function login(req, res) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await findByEmail(email);
  if (!user || user.status !== 'active' || !bcrypt.compareSync(password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  res.json({ token: signToken(user.id), user: userFromRow(user) });
}

async function me(req, res) {
  const user = await prisma.user.findUnique({ where: { id: req.userId } });
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  res.json({ user: userFromRow(user) });
}

function getProfile(req, res) {
  return me(req, res);
}

async function updateProfile(req, res) {
  const fields = {
    fullName: ['full_name', 100],
    phone: ['phone', 40],
    region: ['region', 80],
    website: ['website', 200],
    bio: ['bio', 500],
  };
  const values = {};
  for (const [input, [column, maxLength]] of Object.entries(fields)) {
    const value = String(req.body[input] || '').trim();
    if (value.length > maxLength) return res.status(400).json({ error: `${input} must be ${maxLength} characters or fewer.` });
    values[column] = value;
  }
  if (values.website) {
    try {
      const website = new URL(values.website);
      if (!['http:', 'https:'].includes(website.protocol)) throw new Error();
    } catch {
      return res.status(400).json({ error: 'Enter a valid website URL beginning with http:// or https://.' });
    }
  }
  const avatarDataUrl = String(req.body.avatarDataUrl || '');
  if (avatarDataUrl) {
    const match = avatarDataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!match) return res.status(400).json({ error: 'Profile photo must be a PNG, JPEG, or WebP image.' });
    const imageBytes = Buffer.from(match[2], 'base64');
    const validSignature = match[1] === 'png'
      ? imageBytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : match[1] === 'jpeg'
        ? imageBytes[0] === 255 && imageBytes[1] === 216
        : imageBytes.toString('ascii', 0, 4) === 'RIFF' && imageBytes.toString('ascii', 8, 12) === 'WEBP';
    if (imageBytes.length > 512 * 1024) return res.status(400).json({ error: 'Profile photo must be 512 KB or smaller.' });
    if (!validSignature) return res.status(400).json({ error: 'The uploaded file is not a valid supported image.' });
  }
  let user;
  try {
    user = await prisma.user.update({
      where: { id: req.userId },
      data: {
        fullName: values.full_name,
        phone: values.phone,
        region: values.region,
        website: values.website,
        bio: values.bio,
        avatarDataUrl,
      },
    });
  } catch (error) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'Account not found.' });
    throw error;
  }
  res.json({ user: userFromRow(user) });
}

async function changePassword(req, res) {
  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = String(req.body.newPassword || '');
  if (newPassword.length < 10 || newPassword.length > 128) {
    return res.status(400).json({ error: 'New password must be between 10 and 128 characters.' });
  }
  const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { passwordHash: true } });
  if (!user || !bcrypt.compareSync(currentPassword, user.passwordHash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  if (bcrypt.compareSync(newPassword, user.passwordHash)) {
    return res.status(400).json({ error: 'Choose a new password that is different from your current one.' });
  }
  await prisma.user.update({
    where: { id: req.userId },
    data: { passwordHash: bcrypt.hashSync(newPassword, 12) },
  });
  res.json({ ok: true });
}

module.exports = { register, login, me, getProfile, updateProfile, changePassword };
