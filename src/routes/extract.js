const express = require("express");
const { createJob, getJob } = require("../store/jobStore");
const { streamArtifact } = require("../services/artifacts");
const { publishEvent } = require("../services/kafka");
const { extractRequestSchema, assertPublicHttpUrl } = require("../utils/validation");

const extractRouter = express.Router();

extractRouter.post("/extract", async (req, res, next) => {
  try {
    const parsed = extractRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid request body",
        issues: parsed.error.issues
      });
    }

    const payload = parsed.data;
    payload.url = await assertPublicHttpUrl(payload.url);

    const job = createJob(payload);

    await publishEvent({
      jobId: job.id,
      status: "job_created",
      url: payload.url,
      pageCount: 0,
      durationMs: 0,
      artifactSizes: null,
      timestamp: new Date().toISOString()
    });

    return res.status(202).json({
      jobId: job.id,
      status: job.status
    });
  } catch (error) {
    return next(error);
  }
});

extractRouter.get("/extract/:jobId", (req, res) => {
  const job = getJob(req.params.jobId);

  if (!job) {
    return res.status(404).json({ error: "Job not found" });
  }

  return res.json({
    jobId: job.id,
    status: job.status,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
    pageCount: job.pageCount,
    artifactSizes: job.artifacts?.sizes || null,
    error: job.status === "failed" ? job.error : undefined
  });
});

extractRouter.get("/extract/:jobId/raw", (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Job not found" });
  if (job.status !== "completed" || !job.artifacts?.paths?.rawPath) {
    return res.status(409).json({ error: "Artifacts not ready" });
  }
  return streamArtifact(res, job.artifacts.paths.rawPath);
});

extractRouter.get("/extract/:jobId/extracted", (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Job not found" });
  if (job.status !== "completed" || !job.artifacts?.paths?.extractedPath) {
    return res.status(409).json({ error: "Artifacts not ready" });
  }
  return streamArtifact(res, job.artifacts.paths.extractedPath);
});

extractRouter.get("/extract/:jobId/spec", (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: "Job not found" });
  if (job.status !== "completed" || !job.artifacts?.paths?.specPath) {
    return res.status(409).json({ error: "Artifacts not ready" });
  }
  return streamArtifact(res, job.artifacts.paths.specPath);
});

module.exports = { extractRouter };
