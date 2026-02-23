function buildMetadata({ jobId, createdAt, completedAt, pageCount, artifactSizes }) {
  return {
    jobId,
    status: "completed",
    createdAt,
    completedAt,
    pageCount,
    artifactSizes
  };
}

module.exports = { buildMetadata };
