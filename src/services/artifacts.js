const fs = require("fs");
const path = require("path");

function ensureJobDir(jobId) {
  const dir = path.join(__dirname, "..", "..", "jobs", jobId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function writeJson(filePath, payload) {
  const json = JSON.stringify(payload, null, 2);
  fs.writeFileSync(filePath, json, "utf-8");
  return Buffer.byteLength(json);
}

function writeArtifacts(jobId, { raw, extracted, spec, metadata }) {
  const dir = ensureJobDir(jobId);
  const rawPath = path.join(dir, "raw.json");
  const extractedPath = path.join(dir, "extracted.json");
  const specPath = path.join(dir, "spec.json");
  const metadataPath = path.join(dir, "metadata.json");

  const rawBytes = writeJson(rawPath, raw);
  const extractedBytes = writeJson(extractedPath, extracted);
  const specBytes = writeJson(specPath, spec);
  writeJson(metadataPath, metadata);

  return {
    dir,
    rawPath,
    extractedPath,
    specPath,
    metadataPath,
    sizes: {
      rawBytes,
      extractedBytes,
      specBytes
    }
  };
}

function streamArtifact(res, filePath) {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: "Artifact not found" });
    return;
  }

  res.setHeader("Content-Type", "application/json");
  const stream = fs.createReadStream(filePath);
  stream.on("error", () => {
    res.status(500).json({ error: "Failed to read artifact" });
  });
  stream.pipe(res);
}

module.exports = { writeArtifacts, streamArtifact };
