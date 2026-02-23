function parsePx(value) {
  if (!value) return null;
  const match = String(value).match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  return Number.parseFloat(match[0]);
}

function isUsableColor(value) {
  if (!value) return false;
  const lowered = String(value).toLowerCase();
  if (lowered === "transparent") return false;
  if (lowered.startsWith("rgba") && lowered.endsWith(", 0)")) return false;
  return true;
}

function countBy(nodes, getter) {
  const counts = new Map();
  for (const node of nodes) {
    const value = getter(node);
    if (!value) continue;
    counts.set(value, (counts.get(value) || 0) + 1);
  }
  return counts;
}

function topNFromCountMap(counts, n) {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([value]) => value);
}

function gcd(a, b) {
  if (!b) return a;
  return gcd(b, a % b);
}

function spacingBaseUnit(values) {
  const ints = values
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

function inferTypographyScale(fontSizes) {
  const sizes = fontSizes
    .map(parsePx)
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => b - a);

  if (!sizes.length) {
    return {
      display: null,
      h1: null,
      h2: null,
      body: null,
      caption: null,
      raw: []
    };
  }

  const unique = [...new Set(sizes)];

  const display = unique[0] || null;
  const h1 = unique[1] || display;
  const h2 = unique[2] || h1;
  const body = unique[Math.floor(unique.length / 2)] || h2;
  const caption = unique[unique.length - 1] || body;

  return {
    display,
    h1,
    h2,
    body,
    caption,
    raw: unique
  };
}

function inferRadii(values) {
  const radii = values
    .map(parsePx)
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b);

  if (!radii.length) {
    return { small: null, medium: null, large: null, raw: [] };
  }

  const unique = [...new Set(radii)];
  const small = unique[0] || null;
  const medium = unique[Math.floor(unique.length / 2)] || small;
  const large = unique[unique.length - 1] || medium;

  return { small, medium, large, raw: unique };
}

function inferColorRoles(nodes) {
  const bgCounts = countBy(nodes, (node) => node.styles?.backgroundColor);
  const textCounts = countBy(nodes, (node) => node.styles?.color);

  for (const [color] of bgCounts) {
    if (!isUsableColor(color)) {
      bgCounts.delete(color);
    }
  }
  for (const [color] of textCounts) {
    if (!isUsableColor(color)) {
      textCounts.delete(color);
    }
  }

  const background = topNFromCountMap(bgCounts, 1)[0] || null;
  const surface = topNFromCountMap(bgCounts, 2)[1] || null;
  const textPrimary = topNFromCountMap(textCounts, 1)[0] || null;
  const textSecondary = topNFromCountMap(textCounts, 2)[1] || null;

  const palette = Array.from(
    new Set([
      ...topNFromCountMap(bgCounts, 5),
      ...topNFromCountMap(textCounts, 5)
    ])
  );

  const accent = palette.find((color) => color !== background && color !== textPrimary) || null;

  return {
    palette,
    roles: {
      primary: textPrimary,
      secondary: textSecondary,
      accent,
      background,
      surface,
      textPrimary,
      textSecondary
    }
  };
}

function inferSections(nodes, viewport) {
  const sections = [];
  const hasHeader = nodes.some((node) => node.tag === "header");
  const hasNav = nodes.some((node) => node.tag === "nav");
  const hasFooter = nodes.some((node) => node.tag === "footer");

  if (hasHeader) sections.push({ type: "header" });
  if (hasNav) sections.push({ type: "nav" });

  const viewportHeight = viewport?.height || 900;
  const largeText = nodes.find((node) => {
    const size = parsePx(node.styles?.fontSize);
    return size && size >= 28 && node.position?.y <= viewportHeight * 0.4;
  });

  if (largeText) {
    sections.push({ type: "hero" });
  }

  if (hasFooter) sections.push({ type: "footer" });

  if (!sections.length) {
    sections.push({ type: "content" });
  }

  return sections;
}

function inferMotion(interactions) {
  const samples = interactions.slice(0, 20).map((entry) => entry.transition).filter(Boolean);
  const intensity = samples.length > 15 ? "expressive" : samples.length > 5 ? "moderate" : "subtle";

  return {
    intensity,
    transitionSamples: samples
  };
}

function buildDeterministicSpec({ meta, tokens, nodes, interactions, grouping, responsiveVariants, layoutTree, components }) {
  const colorSystem = inferColorRoles(nodes);
  const typography = inferTypographyScale(tokens.fontSizes || []);
  const spacingBase = spacingBaseUnit(tokens.spacingScale || []);
  const radii = inferRadii(tokens.borderRadiusValues || []);
  const sections = inferSections(nodes, meta.viewport);
  const motion = inferMotion(interactions);

  return {
    meta,
    designSystem: {
      colors: colorSystem,
      typography: {
        fontFamilies: tokens.fonts || [],
        scale: typography
      },
      spacing: {
        baseUnit: spacingBase,
        scale: tokens.spacingScale || []
      },
      radii,
      shadows: tokens.shadows || []
    },
    layout: {
      sections,
      grouping,
      layoutTree
    },
    components,
    responsiveVariants,
    interactions: motion
  };
}

module.exports = {
  buildDeterministicSpec
};
