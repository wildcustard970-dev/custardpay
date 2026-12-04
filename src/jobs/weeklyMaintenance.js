const cron = require('node-cron');
const { maintenanceIsDue, runWeeklyMaintenance } = require('../services/maintenanceService');

let task;

function runWithoutCrashingServer() {
  runWeeklyMaintenance().catch(() => {});
}

function startWeeklyMaintenance() {
  task = cron.schedule('0 3 * * 0', runWithoutCrashingServer);
  if (maintenanceIsDue()) runWithoutCrashingServer();
}

function stopWeeklyMaintenance() {
  if (task) task.stop();
}

module.exports = { startWeeklyMaintenance, stopWeeklyMaintenance };
