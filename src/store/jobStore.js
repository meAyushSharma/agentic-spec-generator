const { randomUUID } = require("crypto");

const jobs = new Map();
const queue = [];
let activeWorkers = 0;
const MAX_CONCURRENT_BROWSERS = 3;

function createJob(payload) {
  const id = randomUUID();
  const now = new Date().toISOString();

  const job = {
    id,
    status: "queued",
    payload,
    createdAt: now,
    completedAt: null,
    updatedAt: now,
    result: null,
    artifacts: null,
    pageCount: 0,
    error: null
  };

  jobs.set(id, job);
  queue.push(id);

  return job;
}

function getJob(id) {
  return jobs.get(id) || null;
}

function updateJob(id, patch) {
  const job = jobs.get(id);
  if (!job) {
    return null;
  }

  const updated = {
    ...job,
    ...patch,
    updatedAt: new Date().toISOString()
  };

  jobs.set(id, updated);
  return updated;
}

function popNextQueuedJob() {
  const nextId = queue.shift();
  if (!nextId) {
    return null;
  }

  return jobs.get(nextId) || null;
}

function canProcessJob() {
  return activeWorkers < MAX_CONCURRENT_BROWSERS;
}

function markWorkerStart() {
  activeWorkers += 1;
}

function markWorkerDone() {
  activeWorkers = Math.max(0, activeWorkers - 1);
}

module.exports = {
  createJob,
  getJob,
  updateJob,
  popNextQueuedJob,
  canProcessJob,
  markWorkerStart,
  markWorkerDone
};
