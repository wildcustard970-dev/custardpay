const { z } = require('zod');

const idParams = z.object({ id: z.string().min(1) });
const userIdParams = z.object({ id: z.coerce.number().int().positive() });

const schemas = {
  adminSession: z.object({
    username: z.string().max(200),
    password: z.string().max(512),
  }),
  register: z.object({
    email: z.string().trim().email().max(254),
    password: z.string().min(10).max(128),
    licenseAccepted: z.literal(true),
    privacyAcknowledged: z.literal(true),
  }),
  login: z.object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(128),
  }),
  changePassword: z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(10).max(128),
  }),
  profile: z.object({
    fullName: z.string().trim().max(100).default(''),
    phone: z.string().trim().max(40).default(''),
    region: z.string().trim().max(80).default(''),
    website: z.string().trim().max(200).default(''),
    bio: z.string().trim().max(500).default(''),
    avatarDataUrl: z.string().max(700000).default(''),
  }),
  support: z.object({
    subject: z.string().trim().min(3).max(120),
    message: z.string().trim().min(10).max(2000),
  }),
  chat: z.object({
    messages: z.array(z.object({
      role: z.enum(['user', 'assistant']),
      content: z.string().trim().min(1).max(2000),
    })).min(1).max(12),
  }).refine((value) => value.messages[value.messages.length - 1].role === 'user', {
    message: 'The latest chat message must be from the user.',
    path: ['messages'],
  }),
  placement: z.object({
    name: z.string().trim().min(1).max(100),
    format: z.string().trim().min(1).max(40).default('Banner'),
    adUnitId: z.string().trim().max(200).default(''),
  }),
  impressionSign: z.object({
    eventId: z.string().trim().min(1).max(200),
    placementId: z.string().trim().min(1).max(200),
  }),
  impressionBatch: z.object({
    placementId: z.string().trim().min(1).max(200),
    count: z.coerce.number().int().min(1).max(1000).default(1),
    deviceId: z.string().trim().min(1).max(200).default('demo-device'),
  }),
  impression: z.object({
    eventId: z.string().trim().min(1).max(200),
    placementId: z.string().trim().min(1).max(200),
    deviceId: z.string().trim().min(1).max(200),
    signature: z.string().trim().min(1).max(200),
    source: z.string().trim().max(100).default('admob'),
  }),
  userSearch: z.object({ search: z.string().trim().max(100).optional() }),
  userId: userIdParams,
  entityId: idParams,
  userStatus: z.object({ status: z.enum(['active', 'suspended']) }),
  announcement: z.object({
    title: z.string().trim().min(3).max(100),
    message: z.string().trim().min(10).max(1500),
  }),
  announcementStatus: z.object({ status: z.enum(['draft', 'published']) }),
  supportStatus: z.object({ status: z.enum(['open', 'resolved']) }),
  placementStatus: z.object({ status: z.enum(['draft', 'pending-review', 'verified', 'rejected']) }),
  payoutStatus: z.object({ status: z.enum(['approved', 'rejected', 'paid']) }),
};

module.exports = schemas;
