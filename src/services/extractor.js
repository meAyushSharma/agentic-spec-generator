const { crawlSite } = require("./crawler");
const { buildSpec } = require("./specBuilder");
const { validateSiteSpec, validateCompactSpec } = require("./schemaValidator");

async function extractUiSpec({ url, viewport, responsive, crawl }) {
  const breakpoints = {
    tablet: { width: 768, height: 1024 },
    mobile: { width: 390, height: 844 }
  };

  const crawlConfig = {
    maxDepth: crawl?.maxDepth ?? 2,
    maxPages: crawl?.maxPages ?? 20
  };

  const { pages, siteMap } = await crawlSite({
    url,
    viewport,
    responsive,
    maxDepth: crawlConfig.maxDepth,
    maxPages: crawlConfig.maxPages,
    breakpoints
  });

  const { extracted, compact } = buildSpec({
    pages,
    siteMap,
    meta: {
      startedAt: new Date().toISOString(),
      baseUrl: url,
      viewport,
      maxDepth: crawlConfig.maxDepth,
      maxPages: crawlConfig.maxPages
    },
    breakpoints
  });

  const validatedExtracted = validateSiteSpec(extracted);
  const validatedCompact = validateCompactSpec(compact);
  const metadata = {
    jobId: null,
    createdAt: new Date().toISOString(),
    completedAt: null,
    pageCount: pages.length,
    artifacts: {
      raw: "raw.json",
      extracted: "extracted.json",
      spec: "spec.json"
    }
  };

  return {
    extracted: validatedExtracted,
    spec: validatedCompact,
    raw: { pages, siteMap },
    metadata
  };
}

module.exports = {
  extractUiSpec
};
