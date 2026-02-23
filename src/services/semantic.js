const { createHash } = require("crypto");

function parseRgb(value) {
  if (!value) return null;
  const match = String(value).match(/rgba?\(([^)]+)\)/i);
  if (!match) return null;
  const parts = match[1].split(",").map((v) => Number.parseFloat(v.trim()));
  if (parts.length < 3 || parts.some((v) => Number.isNaN(v))) return null;
  return { r: parts[0], g: parts[1], b: parts[2] };
}

function luminance({ r, g, b }) {
  const toLinear = (v) => {
    const normalized = v / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
  };
  const rL = toLinear(r);
  const gL = toLinear(g);
  const bL = toLinear(b);
  return 0.2126 * rL + 0.7152 * gL + 0.0722 * bL;
}

function contrastRatio(a, b) {
  if (!a || !b) return 1;
  const lumA = luminance(a) + 0.05;
  const lumB = luminance(b) + 0.05;
  return lumA > lumB ? lumA / lumB : lumB / lumA;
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

function inferColorRoles(nodes, normalizedTokens) {
  const bgCounts = countBy(nodes, (node) => node.styles?.backgroundColor);
  const textCounts = countBy(nodes, (node) => node.styles?.color);

  const background = topNFromCountMap(bgCounts, 1)[0] || null;
  const surface = topNFromCountMap(bgCounts, 2)[1] || null;
  const primaryText = topNFromCountMap(textCounts, 1)[0] || null;
  const secondaryText = topNFromCountMap(textCounts, 2)[1] || null;

  // Heuristic: accent is highest contrast against background among remaining palette.
  const palette = normalizedTokens.colors || [];
  let accent = null;
  let bestContrast = 1;
  const bgRgb = parseRgb(background);

  for (const color of palette) {
    if (!color || color === background || color === primaryText) continue;
    const ratio = contrastRatio(bgRgb, parseRgb(color));
    if (ratio > bestContrast) {
      bestContrast = ratio;
      accent = color;
    }
  }

  return {
    primary: primaryText,
    secondary: secondaryText,
    accent,
    background,
    surface
  };
}

function inferTypographyRoles(typographyScale) {
  // Heuristic: map size tiers to display > h1 > h2 > body > caption.
  return {
    display: typographyScale.display,
    h1: typographyScale.h1,
    h2: typographyScale.h2,
    body: typographyScale.body,
    caption: typographyScale.caption
  };
}

function detectNavbar(nodes) {
  // Heuristic: explicit nav tag OR dense link cluster in top 80px.
  const navNode = nodes.find((node) => node.tag === "nav");
  if (navNode) return navNode;

  const topLinks = nodes.filter((node) => node.tag === "a" && node.bbox?.y <= 80);
  if (topLinks.length >= 4) {
    return topLinks[0];
  }

  return null;
}

function detectHero(nodes, viewport) {
  // Heuristic: large heading near top + CTA button above 50% viewport height.
  const viewportHeight = viewport?.height || 900;
  const largeHeading = nodes.find((node) => {
    const size = Number.parseFloat(String(node.styles?.fontSize || ""));
    return node.tag.startsWith("h") && size >= 28 && node.bbox?.y <= viewportHeight * 0.4;
  });

  if (!largeHeading) return null;

  const cta = nodes.find((node) => node.tag === "button" && node.bbox?.y <= viewportHeight * 0.5);
  if (!cta) return null;

  return largeHeading;
}

function detectGrid(nodes) {
  // Heuristic: container with display grid/flex and 3+ children.
  return (
    nodes.find((node) => node.styles?.display?.includes("grid") && node.childCount >= 3) ||
    nodes.find((node) => node.styles?.display?.includes("flex") && node.childCount >= 3) ||
    null
  );
}

function detectFooter(nodes) {
  // Heuristic: explicit footer tag.
  return nodes.find((node) => node.tag === "footer") || null;
}

function structureHashFor(node) {
  const key = `${node.tag}|${node.styles?.display || ""}|${node.childCount || 0}`;
  return createHash("sha256").update(key).digest("hex").slice(0, 16);
}

function buildComponents(nodes) {
  const groups = new Map();

  for (const node of nodes) {
    const hash = structureHashFor(node);
    const item = groups.get(hash) || {
      name: `${node.tag}-component`,
      structureHash: hash,
      occurrences: 0,
      structure: {
        tag: node.tag,
        role: node.role || "",
        display: node.styles?.display || "",
        childCount: node.childCount || 0
      }
    };

    item.occurrences += 1;
    groups.set(hash, item);
  }

  return [...groups.values()].filter((item) => item.occurrences > 1);
}

function buildSemanticSpec({ rawIR, normalized }) {
  const nodes = rawIR.layout.nodes;
  const colorRoles = inferColorRoles(nodes, normalized.tokens);
  const typographyRoles = inferTypographyRoles(normalized.typography);

  const navbarNode = detectNavbar(nodes);
  const heroNode = detectHero(nodes, rawIR.meta.viewport);
  const gridNode = detectGrid(nodes);
  const footerNode = detectFooter(nodes);

  const sections = [
    navbarNode ? { type: "navbar", anchor: navbarNode.domPath } : null,
    heroNode ? { type: "hero", anchor: heroNode.domPath } : null,
    gridNode ? { type: "grid", anchor: gridNode.domPath } : null,
    footerNode ? { type: "footer", anchor: footerNode.domPath } : null
  ].filter(Boolean);

  const components = buildComponents(nodes);

  return {
    meta: {
      title: rawIR.meta.title,
      description: rawIR.meta.description,
      viewportAnalyzed: rawIR.meta.viewportAnalyzed
    },
    designTokens: {
      colors: normalized.tokens.colors,
      fonts: normalized.tokens.fonts,
      fontSizes: normalized.tokens.fontSizes,
      spacingScale: normalized.tokens.spacingScale,
      borderRadiusValues: normalized.tokens.borderRadiusValues,
      shadows: normalized.tokens.shadows,
      roles: {
        colors: colorRoles,
        typography: typographyRoles
      }
    },
    layoutTree: rawIR.layout.layoutTree,
    layoutSections: sections,
    components,
    responsiveVariants: rawIR.responsiveVariants || {},
    interactions: rawIR.interactions
  };
}

module.exports = {
  buildSemanticSpec
};
