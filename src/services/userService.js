const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const { licenseVersion, privacyVersion } = require('../config/legal');
const prisma = require('../config/prisma');

function userFromRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    status: row.status,
    createdAt: row.createdAt,
    fullName: row.fullName || '',
    phone: row.phone || '',
    region: row.region || '',
    website: row.website || '',
    bio: row.bio || '',
    avatarDataUrl: row.avatarDataUrl || '',
  };
}

function signToken(userId) {
  return jwt.sign({ sub: userId }, jwtSecret, { expiresIn: '12h' });
}

async function findByEmail(email) {
  return prisma.user.findUnique({ where: { email } });
}

async function createUser(email, password, agreements) {
  const acceptedAt = new Date().toISOString();
  try {
    return await prisma.user.create({
      data: {
        email,
        passwordHash: bcrypt.hashSync(password, 12),
        status: 'active',
        createdAt: acceptedAt,
        licenseAcceptedAt: acceptedAt,
        licenseVersion: agreements.licenseAccepted ? licenseVersion : null,
        privacyAcknowledgedAt: acceptedAt,
        privacyVersion: agreements.privacyAcknowledged ? privacyVersion : null,
      },
    });
  } catch (error) {
    if (error.code === 'P2002') return null;
    throw error;
  }
}

module.exports = { userFromRow, signToken, findByEmail, createUser };
