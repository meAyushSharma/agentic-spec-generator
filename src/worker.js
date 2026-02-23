const {
  popNextQueuedJob,
  canProcessJob,
  markWorkerStart,
  markWorkerDone,
  updateJob
} = require("./store/jobStore");
const { extractUiSpec } = require("./services/extractor");
const { writeArtifacts } = require("./services/artifacts");
const { publishEvent } = require("./services/kafka");
const { buildMetadata } = require("./services/jobArtifacts");

const POLL_INTERVAL_MS = 500;

async function processJob(job) {
  updateJob(job.id, { status: "processing" });

  await publishEvent({
    jobId: job.id,
    status: "job_started",
    url: job.payload.url,
    pageCount: 0,
    durationMs: 0,
    artifactSizes: null,
    timestamp: new Date().toISOString()
  });

  try {
    const startedAt = Date.now();
    const { extracted, spec, raw, metadata } = await extractUiSpec(job.payload);
    const completedAt = new Date().toISOString();
    const artifacts = writeArtifacts(job.id, {
      raw,
      extracted,
      spec,
      metadata: {
        ...metadata,
        jobId: job.id,
        completedAt
      }
    });

    const durationMs = Date.now() - startedAt;
    const jobMetadata = buildMetadata({
      jobId: job.id,
      createdAt: job.createdAt,
      completedAt,
      pageCount: raw.pages.length,
      artifactSizes: artifacts.sizes
    });

    updateJob(job.id, {
      status: "completed",
      completedAt,
      result: jobMetadata,
      artifacts: {
        paths: artifacts,
        sizes: artifacts.sizes
      },
      pageCount: raw.pages.length
    });

    await publishEvent({
      jobId: job.id,
      status: "job_completed",
      url: job.payload.url,
      pageCount: raw.pages.length,
      durationMs,
      artifactSizes: artifacts.sizes,
      timestamp: new Date().toISOString()
    });

    console.log(`[job:${job.id}] completed`);
  } catch (error) {
    const completedAt = new Date().toISOString();
    updateJob(job.id, {
      status: "failed",
      completedAt,
      error: error.message || "Extraction failed"
    });

    await publishEvent({
      jobId: job.id,
      status: "job_failed",
      url: job.payload.url,
      pageCount: 0,
      durationMs: 0,
      artifactSizes: null,
      timestamp: new Date().toISOString()
    });

    console.error(`[job:${job.id}] failed`, error);
  }
}

function tick() {
  while (canProcessJob()) {
    const nextJob = popNextQueuedJob();
    if (!nextJob) {
      break;
    }

    markWorkerStart();

    processJob(nextJob)
      .catch((error) => {
        console.error("[worker] unexpected processing error", error);
      })
      .finally(() => {
        markWorkerDone();
      });
  }
}

function startWorker() {
  setInterval(tick, POLL_INTERVAL_MS);
  console.log("[worker] started");
}

module.exports = { startWorker };
