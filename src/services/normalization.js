function parseNumber(value) {
  if (value === null || value === undefined) return null;
  const match = String(value).match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  return Number.parseFloat(match[0]);
}

function normalizeBorderRadius(value) {
  if (!value) return null;
  const lowered = String(value).toLowerCase();
  if (lowered.includes("9999") || lowered.includes("10000")) return "full";
  const numeric = parseNumber(lowered);
  if (numeric && numeric > 1000) return "full";
  return value;
}

function uniqueStable(values) {
  const seen = new Set();
  const result = [];
  for (const value of values) {
    if (value === null || value === undefined) continue;
    const key = typeof value === "string" ? value : JSON.stringify(value);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

function filterShadows(values) {
  return values.filter((value) => {
    if (!value) return false;
    const lowered = String(value).toLowerCase();
    if (lowered === "none") return false;
    if (lowered === "0px 0px 0px 0px") return false;
    return true;
  });
}

function normalizeTokens(tokens) {
  const colors = uniqueStable(tokens.colors || []);
  const fonts = uniqueStable(tokens.fonts || []);
  const fontSizes = uniqueStable(tokens.fontSizes || []);
  const spacingScale = uniqueStable(tokens.spacingScale || []).filter((v) => Number.isFinite(v) && v > 0);
  const borderRadiusValues = uniqueStable((tokens.borderRadiusValues || []).map(normalizeBorderRadius)).filter(Boolean);
  const shadows = uniqueStable(filterShadows(tokens.shadows || []));

  return {
    colors,
    fonts,
    fontSizes,
    spacingScale,
    borderRadiusValues,
    shadows
  };
}

function gcd(a, b) {
  if (!b) return a;
  return gcd(b, a % b);
}

function detectSpacingBase(spacingScale) {
  const ints = spacingScale
    .map((v) => Math.round(v))
    .filter((v) => Number.isFinite(v) && v > 0 && v <= 64);
  if (!ints.length) return 8;

  let result = ints[0];
  for (let i = 1; i < ints.length; i += 1) {
    result = gcd(result, ints[i]);
    if (result === 1) break;
  }

  return result || 8;
}

function normalizeTypographyScale(fontSizes) {
  const parsed = fontSizes
    .map((value) => ({ raw: value, size: parseNumber(value) }))
    .filter((entry) => Number.isFinite(entry.size))
    .sort((a, b) => b.size - a.size);

  const uniqueRaw = [];
  const seen = new Set();
  for (const entry of parsed) {
    if (seen.has(entry.raw)) continue;
    seen.add(entry.raw);
    uniqueRaw.push(entry.raw);
  }

  return {
    raw: uniqueRaw,
    display: uniqueRaw[0] || null,
    h1: uniqueRaw[1] || uniqueRaw[0] || null,
    h2: uniqueRaw[2] || uniqueRaw[1] || uniqueRaw[0] || null,
    body: uniqueRaw[Math.floor(uniqueRaw.length / 2)] || uniqueRaw[0] || null,
    caption: uniqueRaw[uniqueRaw.length - 1] || uniqueRaw[0] || null
  };
}

function normalizeIR(rawIR) {
  const tokens = normalizeTokens(rawIR.tokens || {});
  const spacingBase = detectSpacingBase(tokens.spacingScale);
  const typography = normalizeTypographyScale(tokens.fontSizes);

  return {
    ...rawIR,
    normalized: {
      tokens,
      spacingBase,
      typography
    }
  };
}

module.exports = {
  normalizeIR,
  normalizeTokens,
  normalizeBorderRadius,
  normalizeTypographyScale,
  detectSpacingBase
};
