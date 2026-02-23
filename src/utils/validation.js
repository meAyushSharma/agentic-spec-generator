const dns = require("dns").promises;
const net = require("net");
const { z } = require("zod");

const extractRequestSchema = z.object({
  url: z.string().url(),
  viewport: z
    .object({
      width: z.number().int().positive().max(4096).default(1440),
      height: z.number().int().positive().max(4096).default(900)
    })
    .default({ width: 1440, height: 900 }),
  responsive: z.boolean().default(true),
  crawl: z
    .object({
      maxDepth: z.number().int().min(0).max(5).default(2),
      maxPages: z.number().int().min(1).max(50).default(20)
    })
    .default({ maxDepth: 2, maxPages: 20 })
});

function normalizeHost(hostname) {
  return hostname.replace(/^\[|\]$/g, "");
}

function isPrivateIPv4(ip) {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) {
    return false;
  }

  if (parts[0] === 10) return true;
  if (parts[0] === 127) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 0) return true;

  return false;
}

function isPrivateIPv6(ip) {
  const normalized = ip.toLowerCase();
  return (
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80")
  );
}

async function assertPublicHttpUrl(rawUrl) {
  let parsed;

  try {
    parsed = new URL(rawUrl);
  } catch {
    const error = new Error("Invalid URL.");
    error.status = 400;
    throw error;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    const error = new Error("Only public http/https URLs are allowed.");
    error.status = 400;
    throw error;
  }

  const host = normalizeHost(parsed.hostname);
  const ipType = net.isIP(host);

  if (ipType === 4 && isPrivateIPv4(host)) {
    const error = new Error("Private/internal addresses are blocked.");
    error.status = 400;
    throw error;
  }

  if (ipType === 6 && isPrivateIPv6(host)) {
    const error = new Error("Private/internal addresses are blocked.");
    error.status = 400;
    throw error;
  }

  try {
    const lookups = await dns.lookup(host, { all: true });
    const hasPrivate = lookups.some((entry) =>
      entry.family === 4 ? isPrivateIPv4(entry.address) : isPrivateIPv6(entry.address)
    );

    if (hasPrivate) {
      const error = new Error("Resolved to private/internal address. Blocked.");
      error.status = 400;
      throw error;
    }
  } catch (lookupError) {
    if (lookupError.status) {
      throw lookupError;
    }

    const error = new Error("Unable to resolve host.");
    error.status = 400;
    throw error;
  }

  return parsed.toString();
}

module.exports = {
  extractRequestSchema,
  assertPublicHttpUrl
};
