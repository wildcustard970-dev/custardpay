const fs = require('fs');
const path = require('path');
const prisma = require('../config/prisma');
const { rootDir } = require('../config/env');

const backupDirectory = path.join(rootDir, 'backups');
const stateFile = path.join(backupDirectory, 'maintenance-state.json');
const backupPrefix = 'custardpay-weekly-';
const backupLimit = 8;
const weekMs = 7 * 24 * 60 * 60 * 1000;
let maintenanceRunning = false;

function readLastCompletedAt() {
  try {
    const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    const time = Date.parse(state.lastCompletedAt);
    return Number.isFinite(time) ? time : 0;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('Maintenance state is unreadable; a catch-up run will be attempted.');
    }
    return 0;
  }
}

function removeExcessBackups() {
  const backups = fs.readdirSync(backupDirectory)
    .filter((name) => /^custardpay-weekly-[0-9T.-]+Z\.db$/.test(name))
    .sort();
  for (const oldBackup of backups.slice(0, Math.max(0, backups.length - backupLimit))) {
    fs.unlinkSync(path.join(backupDirectory, oldBackup));
  }
}

async function runWeeklyMaintenance() {
  if (maintenanceRunning) {
    console.log('Weekly maintenance is already running; skipping overlapping run.');
    return;
  }
  maintenanceRunning = true;
  let backupPath;
  let backupCreated = false;
  try {
    fs.mkdirSync(backupDirectory, { recursive: true });
    const check = await prisma.$queryRaw`PRAGMA integrity_check`;
    if (!Array.isArray(check) || check.length !== 1 || check[0].integrity_check !== 'ok') {
      throw new Error('SQLite integrity check reported database issues.');
    }

    const timestamp = new Date().toISOString().replace(/:/g, '-');
    backupPath = path.join(backupDirectory, `${backupPrefix}${timestamp}.db`);
    const escapedPath = backupPath.replace(/'/g, "''");
    await prisma.$executeRawUnsafe(`VACUUM INTO '${escapedPath}'`);
    backupCreated = true;
    await prisma.$queryRaw`PRAGMA optimize`;

    const completedAt = new Date().toISOString();
    removeExcessBackups();
    fs.writeFileSync(stateFile, JSON.stringify({ lastCompletedAt: completedAt }, null, 2));
    console.log(`Weekly maintenance completed; database backup saved to ${path.relative(rootDir, backupPath)}.`);
  } catch (error) {
    if (!backupCreated && backupPath && fs.existsSync(backupPath)) {
      try {
        fs.unlinkSync(backupPath);
      } catch (cleanupError) {
        console.error('Could not remove incomplete maintenance backup:', cleanupError.message);
      }
    }
    console.error('Weekly maintenance failed:', error.message);
    throw error;
  } finally {
    maintenanceRunning = false;
  }
}

function maintenanceIsDue() {
  return Date.now() - readLastCompletedAt() >= weekMs;
}

module.exports = { runWeeklyMaintenance, maintenanceIsDue };
