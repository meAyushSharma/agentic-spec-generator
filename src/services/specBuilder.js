const { normalizeIR } = require("./normalization");
const { buildSemanticSpec } = require("./semantic");
const { postProcessSpec } = require("./postProcess");
const { createHash } = require("crypto");

function hashString(value) {
  return createHash("sha256").update(value).digest("hex").slice(0, 16);
}

function buildElementMap(elementIndex) {
  const map = new Map();
  for (const el of elementIndex) {
    map.set(el.domPath, el);
  }
  return map;
}

function diffResponsive(base, variant) {
  const diffs = [];
  const baseMap = buildElementMap(base.elementIndex);
  const variantMap = buildElementMap(variant.elementIndex);

  for (const [path, baseEl] of baseMap) {
    const variantEl = variantMap.get(path);
    if (!variantEl) continue;

    const sizeDelta = {
      width: variantEl.bbox.width - baseEl.bbox.width,
      height: variantEl.bbox.height - baseEl.bbox.height
    };
    const positionDelta = {
      x: variantEl.bbox.x - baseEl.bbox.x,
      y: variantEl.bbox.y - baseEl.bbox.y
    };

    if (
      sizeDelta.width !== 0 ||
      sizeDelta.height !== 0 ||
      positionDelta.x !== 0 ||
      positionDelta.y !== 0 ||
      baseEl.visibility.isVisible !== variantEl.visibility.isVisible
    ) {
      diffs.push({
        domPath: path,
        visibilityChanged: baseEl.visibility.isVisible !== variantEl.visibility.isVisible,
        sizeDelta,
        positionDelta
      });
    }
  }

  return diffs;
}

function buildComponentLibrary(pages) {
  const library = new Map();

  for (const page of pages) {
    for (const component of page.semantic.components) {
      const entry = library.get(component.structureHash) || {
        structureHash: component.structureHash,
        name: component.name,
        occurrences: 0,
        routes: [],
        firstAppearance: page.route,
        structure: component.structure
      };

      entry.occurrences += component.occurrences;
      if (!entry.routes.includes(page.route)) {
        entry.routes.push(page.route);
      }

      library.set(component.structureHash, entry);
    }
  }

  return Array.from(library.values());
}

function buildLayoutTemplates(pages) {
  const templates = new Map();

  for (const page of pages) {
    const regions = page.semantic.layoutSections.map((section) => section.type).join("|");
    const fingerprint = hashString(regions || page.route);
    const entry = templates.get(fingerprint) || {
      templateId: fingerprint,
      regionStructure: page.semantic.layoutSections,
      routes: [],
      structuralMetrics: {
        sectionCount: page.semantic.layoutSections.length
      }
    };

    entry.routes.push(page.route);
    templates.set(fingerprint, entry);
  }

  return Array.from(templates.values());
}

function layoutSimilarity(a, b) {
  const aSet = new Set(a.semantic.layoutSections.map((s) => s.type));
  const bSet = new Set(b.semantic.layoutSections.map((s) => s.type));
  const intersection = [...aSet].filter((x) => bSet.has(x)).length;
  const union = new Set([...aSet, ...bSet]).size || 1;
  return intersection / union;
}

function buildPageComparisons(pages) {
  const comparisons = [];

  for (let i = 0; i < pages.length; i += 1) {
    for (let j = i + 1; j < pages.length; j += 1) {
      const a = pages[i];
      const b = pages[j];
      comparisons.push({
        routes: [a.route, b.route],
        layoutSimilarity: layoutSimilarity(a, b)
      });
    }
  }

  return comparisons;
}

function aggregateGlobalTokens(pages) {
  const counts = {
    colors: new Map(),
    fonts: new Map(),
    fontSizes: new Map(),
    spacingScale: new Map(),
    borderRadiusValues: new Map(),
    shadows: new Map()
  };

  const addCounts = (map, values) => {
    for (const value of values) {
      map.set(value, (map.get(value) || 0) + 1);
    }
  };

  for (const page of pages) {
    const tokens = page.semantic.designTokens;
    addCounts(counts.colors, tokens.colors);
    addCounts(counts.fonts, tokens.fonts);
    addCounts(counts.fontSizes, tokens.fontSizes);
    addCounts(counts.spacingScale, tokens.spacingScale);
    addCounts(counts.borderRadiusValues, tokens.borderRadiusValues);
    addCounts(counts.shadows, tokens.shadows);
  }

  const topFromMap = (map) =>
    [...map.entries()].sort((a, b) => b[1] - a[1]).map(([value]) => value);

  return {
    colors: topFromMap(counts.colors),
    fonts: topFromMap(counts.fonts),
    fontSizes: topFromMap(counts.fontSizes),
    spacingScale: topFromMap(counts.spacingScale),
    borderRadiusValues: topFromMap(counts.borderRadiusValues),
    shadows: topFromMap(counts.shadows),
    counts
  };
}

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

function buildContrastMatrix(tokens, usage) {
  const matrix = [];
  const colors = tokens.colors || [];

  for (const fg of colors) {
    for (const bg of colors) {
      if (fg === bg) continue;
      const ratio = contrastRatio(parseRgb(fg), parseRgb(bg));
      matrix.push({ foreground: fg, background: bg, ratio });
    }
  }

  return { matrix, usage };
}

function buildTokenDiffs(globalTokens, pageTokens) {
  const diffs = {};
  for (const key of ["colors", "fonts", "fontSizes", "spacingScale", "borderRadiusValues", "shadows"]) {
    const globalSet = new Set(globalTokens[key] || []);
    const pageSet = new Set(pageTokens[key] || []);
    diffs[key] = {
      newValues: [...pageSet].filter((v) => !globalSet.has(v)),
      missingValues: [...globalSet].filter((v) => !pageSet.has(v))
    };
  }
  return diffs;
}

function buildProcessedPages(pages, meta) {
  return pages.map((page) => {
    const analyzed = ["desktop", ...Object.keys(page.responsive || {})];
    const rawIR = {
      meta: {
        title: page.base.title,
        description: page.base.description,
        viewportAnalyzed: analyzed,
        viewport: meta.viewport,
        url: page.url
      },
      tokens: page.base.tokens,
      layout: {
        layoutTree: page.base.domTree,
        nodes: page.base.elementIndex,
        grouping: {
          flexParents: page.base.elementIndex.filter((el) => el.styles.display.includes("flex")).map((el) => el.domPath),
          gridParents: page.base.elementIndex.filter((el) => el.styles.display.includes("grid")).map((el) => el.domPath)
        }
      },
      components: [],
      interactions: page.base.hoverRules.map((rule) => ({
        element: rule.selector,
        hoverStyles: rule.styles,
        transition: rule.transition
      })),
      responsiveVariants: Object.fromEntries(
        Object.entries(page.responsive || {}).map(([key, data]) => [key, data.domTree])
      )
    };

    const normalized = normalizeIR(rawIR);
    const semanticSpec = buildSemanticSpec({ rawIR, normalized: normalized.normalized });
    const postProcessed = postProcessSpec(semanticSpec);

    const responsive = {};
    for (const [key, data] of Object.entries(page.responsive || {})) {
      responsive[key] = diffResponsive(page.base, data);
    }

    return {
      route: page.route,
      url: page.url,
      depth: page.depth,
      base: page.base,
      semantic: postProcessed,
      responsiveDiffs: responsive,
      elementIndex: page.base.elementIndex,
      tokenUsage: page.base.tokenUsage,
      normalized: normalized.normalized
    };
  });
}

function buildExtractedSpec({ pages, siteMap, meta, breakpoints }) {
  const processedPages = buildProcessedPages(pages, meta);
  const componentLibrary = buildComponentLibrary(processedPages);
  const layoutTemplates = buildLayoutTemplates(processedPages);
  const pageComparisons = buildPageComparisons(processedPages);
  const globalTokens = aggregateGlobalTokens(processedPages);

  const pagesObject = Object.fromEntries(
    processedPages.map((page) => [page.route, {
      route: page.route,
      url: page.url,
      depth: page.depth,
      raw: page.base,
      spec: page.semantic,
      normalized: page.normalized,
      responsiveDiffs: page.responsiveDiffs,
      tokenUsage: page.tokenUsage,
      tokenDiffs: buildTokenDiffs(globalTokens, page.semantic.designTokens)
    }])
  );

  const rawElementIndex = Object.fromEntries(
    processedPages.map((page) => [page.route, page.elementIndex])
  );

  const designTokenUsage = Object.fromEntries(
    processedPages.map((page) => [page.route, page.tokenUsage])
  );

  const colorSystem = {
    palette: globalTokens.colors,
    contrast: buildContrastMatrix(globalTokens, designTokenUsage)
  };

  return {
    meta: {
      startedAt: meta.startedAt,
      baseUrl: meta.baseUrl,
      pagesCrawled: processedPages.length,
      maxDepth: meta.maxDepth,
      maxPages: meta.maxPages,
      breakpoints
    },
    frameworkIndicators: processedPages.reduce((acc, page) => ({
      ...acc,
      [page.route]: page.base.frameworkIndicators
    }), {}),
    siteMap,
    layoutTemplates,
    pages: pagesObject,
    pageComparisons,
    globalDesignSystem: {
      tokens: globalTokens
    },
    designTokens: {
      global: globalTokens,
      perPage: processedPages.reduce((acc, page) => ({
        ...acc,
        [page.route]: page.semantic.designTokens
      }), {}),
      usage: designTokenUsage
    },
    designTokenDifferences: processedPages.reduce((acc, page) => ({
      ...acc,
      [page.route]: buildTokenDiffs(globalTokens, page.semantic.designTokens)
    }), {}),
    typographySystem: {
      sizes: globalTokens.fontSizes,
      perPage: processedPages.reduce((acc, page) => ({
        ...acc,
        [page.route]: page.semantic.designTokens.roles.typography
      }), {})
    },
    colorSystem,
    spacingSystem: {
      scale: globalTokens.spacingScale,
      perPage: processedPages.reduce((acc, page) => ({
        ...acc,
        [page.route]: page.semantic.designTokens.spacingScale
      }), {})
    },
    componentLibrary,
    interactionMap: processedPages.reduce((acc, page) => ({
      ...acc,
      [page.route]: page.semantic.interactions
    }), {}),
    accessibilityReport: processedPages.reduce((acc, page) => ({
      ...acc,
      [page.route]: page.base.accessibility
    }), {}),
    performanceMetrics: processedPages.reduce((acc, page) => ({
      ...acc,
      [page.route]: page.base.performance
    }), {}),
    rawElementIndex
  };
}

function buildSpec({ pages, siteMap, meta, breakpoints }) {
  const extracted = buildExtractedSpec({ pages, siteMap, meta, breakpoints });

  // Compact spec: remove rawElementIndex, raw per-page payloads, and large arrays.
  const compactPages = Object.fromEntries(
    Object.entries(extracted.pages).map(([route, page]) => [route, {
      route: page.route,
      url: page.url,
      depth: page.depth,
      spec: page.spec,
      normalized: page.normalized,
      responsiveDiffs: page.responsiveDiffs,
      tokenUsage: page.tokenUsage,
      tokenDiffs: page.tokenDiffs
    }])
  );

  const compact = {
    meta: extracted.meta,
    frameworkIndicators: extracted.frameworkIndicators,
    siteMap: extracted.siteMap,
    layoutTemplates: extracted.layoutTemplates,
    pages: compactPages,
    pageComparisons: extracted.pageComparisons,
    globalDesignSystem: extracted.globalDesignSystem,
    designTokens: extracted.designTokens,
    designTokenDifferences: extracted.designTokenDifferences,
    typographySystem: extracted.typographySystem,
    colorSystem: extracted.colorSystem,
    spacingSystem: extracted.spacingSystem,
    componentLibrary: extracted.componentLibrary,
    interactionMap: extracted.interactionMap,
    accessibilityReport: extracted.accessibilityReport,
    performanceMetrics: extracted.performanceMetrics
  };

  return { extracted, compact };
}

module.exports = { buildSpec, buildExtractedSpec };
