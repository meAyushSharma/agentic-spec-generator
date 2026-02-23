function parseNumber(value) {
  if (value === null || value === undefined) return null;
  const match = String(value).match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  return Number.parseFloat(match[0]);
}

function uniqueSorted(values, numeric = false) {
  const unique = Array.from(new Set(values));
  if (numeric) {
    return unique.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  }
  return unique.sort();
}

function sortFontSizes(values) {
  const unique = Array.from(new Set(values));
  return unique.sort((a, b) => {
    const aNum = parseNumber(a) ?? 0;
    const bNum = parseNumber(b) ?? 0;
    return bNum - aNum;
  });
}

function stableComponentSort(a, b) {
  if (b.occurrences !== a.occurrences) return b.occurrences - a.occurrences;
  return a.name.localeCompare(b.name);
}

function postProcessSpec(spec) {
  return {
    meta: {
      title: spec.meta.title,
      description: spec.meta.description,
      viewportAnalyzed: [...spec.meta.viewportAnalyzed]
    },
    designTokens: {
      colors: uniqueSorted(spec.designTokens.colors),
      fonts: uniqueSorted(spec.designTokens.fonts),
      fontSizes: sortFontSizes(spec.designTokens.fontSizes),
      spacingScale: uniqueSorted(spec.designTokens.spacingScale, true),
      borderRadiusValues: uniqueSorted(spec.designTokens.borderRadiusValues),
      shadows: uniqueSorted(spec.designTokens.shadows),
      roles: spec.designTokens.roles
    },
    layoutTree: spec.layoutTree,
    layoutSections: spec.layoutSections || [],
    components: [...spec.components].sort(stableComponentSort),
    responsiveVariants: spec.responsiveVariants || {},
    interactions: spec.interactions || []
  };
}

module.exports = { postProcessSpec };
