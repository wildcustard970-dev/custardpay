const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const prisma = require('../src/config/prisma');
const { rootDir, dbFile } = require('../src/config/env');

async function readRows(database, table) {
  const statement = database.prepare(`SELECT * FROM "${table}"`);
  const rows = [];
  while (statement.step()) rows.push(statement.getAsObject());
  statement.free();
  return rows;
}

async function migrate() {
  if (!fs.existsSync(dbFile)) {
    throw new Error(`Legacy SQLite database not found: ${dbFile}`);
  }

  const existingCounts = await Promise.all([
    prisma.user.count(),
    prisma.placement.count(),
    prisma.impression.count(),
    prisma.payoutRequest.count(),
    prisma.supportMessage.count(),
    prisma.siteAnnouncement.count(),
  ]);
  if (existingCounts.some((count) => count > 0)) {
    throw new Error('Prisma database already contains records; refusing to overwrite or merge legacy data.');
  }

  const SQL = await initSqlJs({
    locateFile: (file) => path.join(rootDir, 'node_modules', 'sql.js', 'dist', file),
  });
  const source = new SQL.Database(fs.readFileSync(dbFile));
  const legacy = {
    users: await readRows(source, 'users'),
    placements: await readRows(source, 'placements'),
    impressions: await readRows(source, 'impressions'),
    payoutRequests: await readRows(source, 'payout_requests'),
    supportMessages: await readRows(source, 'support_messages'),
    announcements: await readRows(source, 'site_announcements'),
  };
  source.close();

  await prisma.$transaction(async (tx) => {
    for (const row of legacy.users) {
      await tx.user.create({
        data: {
          id: Number(row.id),
          email: row.email,
          passwordHash: row.password_hash,
          status: row.status,
          createdAt: row.created_at,
          fullName: row.full_name || '',
          phone: row.phone || '',
          region: row.region || '',
          website: row.website || '',
          bio: row.bio || '',
          avatarDataUrl: row.avatar_data_url || '',
        },
      });
    }
    for (const row of legacy.placements) {
      await tx.placement.create({
        data: {
          id: row.id,
          userId: Number(row.user_id),
          name: row.name,
          format: row.format,
          adUnitId: row.ad_unit_id,
          status: row.status,
          createdAt: row.created_at,
        },
      });
    }
    for (const row of legacy.impressions) {
      await tx.impression.create({
        data: {
          id: row.id,
          userId: Number(row.user_id),
          placementId: row.placement_id,
          deviceId: row.device_id,
          source: row.source,
          verified: Boolean(row.verified),
          amountCents: Number(row.amount_cents),
          receivedAt: row.received_at,
        },
      });
    }
    for (const row of legacy.payoutRequests) {
      await tx.payoutRequest.create({
        data: {
          id: row.id,
          userId: Number(row.user_id),
          amountCents: Number(row.amount_cents),
          status: row.status,
          payoutMethod: row.payout_method,
          createdAt: row.created_at,
          reviewedAt: row.reviewed_at,
        },
      });
    }
    for (const row of legacy.supportMessages) {
      await tx.supportMessage.create({
        data: {
          id: row.id,
          userId: Number(row.user_id),
          subject: row.subject,
          message: row.message,
          status: row.status,
          createdAt: row.created_at,
        },
      });
    }
    for (const row of legacy.announcements) {
      await tx.siteAnnouncement.create({
        data: {
          id: row.id,
          title: row.title,
          message: row.message,
          status: row.status,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        },
      });
    }
  }, { timeout: 60_000 });

  console.log('Legacy SQLite migration complete:', Object.fromEntries(
    Object.entries(legacy).map(([table, rows]) => [table, rows.length]),
  ));
}

migrate()
  .catch((error) => {
    console.error('Legacy SQLite migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
