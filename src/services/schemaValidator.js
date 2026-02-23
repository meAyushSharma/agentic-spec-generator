const { z } = require("zod");

const layoutNodeSchema = z.object({
  id: z.number().optional(),
  tag: z.string(),
  role: z.string().optional(),
  region: z.string().optional(),
  depth: z.number().optional(),
  domPath: z.string().optional(),
  children: z.array(z.any())
});

const componentSchema = z.object({
  name: z.string(),
  structureHash: z.string(),
  occurrences: z.number(),
  structure: z.object({
    tag: z.string(),
    role: z.string().optional(),
    display: z.string().optional(),
    childCount: z.number().optional()
  })
});

const pageSpecSchema = z.object({
  meta: z.object({
    title: z.string(),
    description: z.string(),
    viewportAnalyzed: z.array(z.string())
  }),
  designTokens: z.object({
    colors: z.array(z.string()),
    fonts: z.array(z.string()),
    fontSizes: z.array(z.string()),
    spacingScale: z.array(z.number()),
    borderRadiusValues: z.array(z.string()),
    shadows: z.array(z.string()),
    roles: z.record(z.any())
  }),
  layoutTree: layoutNodeSchema,
  layoutSections: z.array(z.any()).optional(),
  components: z.array(componentSchema),
  responsiveVariants: z.record(z.any()).optional(),
  interactions: z.array(z.any())
});

const siteSpecSchema = z
  .object({
    meta: z.object({
      startedAt: z.string(),
      baseUrl: z.string(),
      pagesCrawled: z.number(),
      maxDepth: z.number(),
      maxPages: z.number(),
      breakpoints: z.record(z.any())
    }),
    frameworkIndicators: z.record(z.any()),
    siteMap: z.array(z.object({ route: z.string(), links: z.array(z.string()) })),
    layoutTemplates: z.array(z.any()),
    pages: z.record(
      z.object({
        route: z.string(),
        url: z.string(),
        depth: z.number(),
        raw: z.any(),
        spec: pageSpecSchema,
        normalized: z.any(),
        responsiveDiffs: z.record(z.any())
      })
    ),
    pageComparisons: z.array(z.any()),
    globalDesignSystem: z.object({ tokens: z.any() }),
    designTokens: z.object({
      global: z.any(),
      perPage: z.record(z.any())
    }),
    designTokenDifferences: z.record(z.any()),
    typographySystem: z.any(),
    colorSystem: z.any(),
    spacingSystem: z.any(),
    componentLibrary: z.array(z.any()),
    interactionMap: z.record(z.any()),
    accessibilityReport: z.record(z.any()),
    performanceMetrics: z.record(z.any()),
    rawElementIndex: z.record(z.any())
  })
  .strict();

const compactSpecSchema = z
  .object({
    meta: z.object({
      startedAt: z.string(),
      baseUrl: z.string(),
      pagesCrawled: z.number(),
      maxDepth: z.number(),
      maxPages: z.number(),
      breakpoints: z.record(z.any())
    }),
    frameworkIndicators: z.record(z.any()),
    siteMap: z.array(z.object({ route: z.string(), links: z.array(z.string()) })),
    layoutTemplates: z.array(z.any()),
    pages: z.record(
      z.object({
        route: z.string(),
        url: z.string(),
        depth: z.number(),
        spec: pageSpecSchema,
        normalized: z.any(),
        responsiveDiffs: z.record(z.any()),
        tokenUsage: z.any(),
        tokenDiffs: z.any()
      })
    ),
    pageComparisons: z.array(z.any()),
    globalDesignSystem: z.object({ tokens: z.any() }),
    designTokens: z.object({
      global: z.any(),
      perPage: z.record(z.any()),
      usage: z.record(z.any())
    }),
    designTokenDifferences: z.record(z.any()),
    typographySystem: z.any(),
    colorSystem: z.any(),
    spacingSystem: z.any(),
    componentLibrary: z.array(z.any()),
    interactionMap: z.record(z.any()),
    accessibilityReport: z.record(z.any()),
    performanceMetrics: z.record(z.any())
  })
  .strict();

function validateSiteSpec(spec) {
  const result = siteSpecSchema.safeParse(spec);
  if (!result.success) {
    const error = new Error("Spec validation failed");
    error.details = result.error.issues;
    throw error;
  }
  return result.data;
}

function validateCompactSpec(spec) {
  const result = compactSpecSchema.safeParse(spec);
  if (!result.success) {
    const error = new Error("Compact spec validation failed");
    error.details = result.error.issues;
    throw error;
  }
  return result.data;
}

module.exports = { validateSiteSpec, validateCompactSpec };
