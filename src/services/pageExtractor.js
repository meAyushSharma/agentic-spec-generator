const JOB_TIMEOUT_MS = 30_000;

async function waitForDomQuiet(page, quietMs = 800, timeoutMs = 4000) {
  await page.evaluate(
    ({ quietMs, timeoutMs }) =>
      new Promise((resolve) => {
        let timeout = setTimeout(done, timeoutMs);
        let quiet = setTimeout(done, quietMs);
        const observer = new MutationObserver(() => {
          clearTimeout(quiet);
          quiet = setTimeout(done, quietMs);
        });
        observer.observe(document, { subtree: true, childList: true, attributes: true });
        function done() {
          observer.disconnect();
          clearTimeout(timeout);
          clearTimeout(quiet);
          resolve(true);
        }
      }),
    { quietMs, timeoutMs }
  );
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    const total = document.body?.scrollHeight || 0;
    const step = Math.max(200, Math.floor(window.innerHeight * 0.6));
    let current = 0;

    while (current < total) {
      window.scrollTo(0, current);
      await new Promise((r) => setTimeout(r, 100));
      current += step;
    }

    window.scrollTo(0, 0);
  });
}

async function extractPageAtViewport(page, { url, route, viewport }) {
  const navStarted = Date.now();
  await page.goto(url, { waitUntil: "networkidle", timeout: JOB_TIMEOUT_MS });
  await waitForDomQuiet(page);
  await autoScroll(page);
  await waitForDomQuiet(page, 600, 2000);

  const extractionStarted = Date.now();

  const snapshot = await page.evaluate((route) => {
    const acceptedTags = new Set([
      "main",
      "header",
      "footer",
      "section",
      "article",
      "nav",
      "aside",
      "body",
      "html",
      "div",
      "button",
      "a",
      "input",
      "img",
      "ul",
      "ol",
      "li",
      "p",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "span",
      "form",
      "label",
      "textarea",
      "select"
    ]);

    const colors = new Map();
    const fonts = new Map();
    const fontSizes = new Map();
    const spacingScale = new Map();
    const borderRadiusValues = new Map();
    const shadows = new Map();

    const elementIndex = [];
    let idCounter = 0;

    const countValue = (map, value) => {
      if (!value) return;
      map.set(value, (map.get(value) || 0) + 1);
    };

    const isVisible = (el, style) => {
      if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return false;
      return true;
    };

    const cssVarMap = (style) => {
      const vars = {};
      for (const prop of style) {
        if (prop.startsWith("--")) {
          vars[prop] = style.getPropertyValue(prop);
        }
      }
      return vars;
    };

    const regionFor = (el) => {
      const tag = el.tagName.toLowerCase();
      if (["header", "nav", "main", "aside", "footer"].includes(tag)) return tag;
      const role = el.getAttribute("role");
      if (role && ["banner", "navigation", "main", "complementary", "contentinfo"].includes(role)) {
        return role;
      }
      return "section";
    };

      const domPath = (el) => {
      const segments = [];
      let current = el;
      while (current && current.nodeType === Node.ELEMENT_NODE) {
        const tag = current.tagName.toLowerCase();
        let index = 1;
        if (current.parentElement) {
          const siblings = Array.from(current.parentElement.children).filter((child) => child.tagName === current.tagName);
          index = siblings.indexOf(current) + 1;
        }
        segments.unshift(`${tag}:nth-of-type(${index})`);
        current = current.parentElement;
      }
      return segments.join("> ");
    };

    const buildNode = (el, depth, parentId, region) => {
      const tag = el.tagName.toLowerCase();
      if (!acceptedTags.has(tag) && depth > 0) return null;

      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      const elementId = ++idCounter;
      const path = domPath(el);

      const styles = {
        display: style.display,
        position: style.position,
        top: style.top,
        right: style.right,
        bottom: style.bottom,
        left: style.left,
        width: style.width,
        height: style.height,
        margin: style.margin,
        padding: style.padding,
        boxSizing: style.boxSizing,
        overflow: style.overflow,
        zIndex: style.zIndex,
        fontFamily: style.fontFamily,
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
        lineHeight: style.lineHeight,
        letterSpacing: style.letterSpacing,
        textTransform: style.textTransform,
        textDecoration: style.textDecoration,
        color: style.color,
        backgroundColor: style.backgroundColor,
        backgroundImage: style.backgroundImage,
        borderRadius: style.borderRadius,
        borderWidth: style.borderWidth,
        borderStyle: style.borderStyle,
        borderColor: style.borderColor,
        boxShadow: style.boxShadow,
        transform: style.transform,
        animationName: style.animationName,
        animationDuration: style.animationDuration,
        animationTimingFunction: style.animationTimingFunction,
        transitionProperty: style.transitionProperty,
        transitionDuration: style.transitionDuration,
        transitionTimingFunction: style.transitionTimingFunction,
        opacity: style.opacity,
        visibility: style.visibility,
        cssVariables: cssVarMap(style)
      };

      countValue(colors, style.color);
      countValue(colors, style.backgroundColor);
      countValue(fonts, style.fontFamily);
      countValue(fontSizes, style.fontSize);
      countValue(spacingScale, parseFloat(style.marginTop) || 0);
      countValue(spacingScale, parseFloat(style.marginBottom) || 0);
      countValue(spacingScale, parseFloat(style.paddingTop) || 0);
      countValue(spacingScale, parseFloat(style.paddingBottom) || 0);
      countValue(borderRadiusValues, style.borderRadius);
      countValue(shadows, style.boxShadow);

      elementIndex.push({
        id: elementId,
        route,
        domPath: path,
        selector: path.replace(/:nth-of-type\((\d+)\)/g, (_, idx) => `:nth-of-type(${idx})`).split("> ").join(" > "),
        tag,
        role: el.getAttribute("role") || "",
        parentId: parentId || null,
        depth,
        region,
        childCount: el.children.length,
        bbox: {
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height)
        },
        textLength: (el.innerText || "").length,
        visibility: {
          isVisible: isVisible(el, style),
          display: style.display,
          visibility: style.visibility,
          opacity: style.opacity
        },
        responsiveFlags: {},
        styles,
        attributes: {
          id: el.id || "",
          name: el.getAttribute("name") || "",
          type: el.getAttribute("type") || "",
          href: el.getAttribute("href") || "",
          src: el.getAttribute("src") || "",
          alt: el.getAttribute("alt") || ""
        }
      });

      const children = [];
      const nextRegion = regionFor(el);

      const traverseChildren = (root) => {
        for (const child of Array.from(root.children)) {
          const node = buildNode(child, depth + 1, elementId, nextRegion);
          if (node) children.push(node);
        }
      };

      traverseChildren(el);
      if (el.shadowRoot) {
        traverseChildren(el.shadowRoot);
      }

      return {
        id: elementId,
        tag,
        role: el.getAttribute("role") || "",
        region: nextRegion,
        depth,
        domPath: path,
        children
      };
    };

    const rootEl = document.body || document.documentElement;
    const domTree =
      buildNode(rootEl, 0, null, "root") ||
      {
        id: 0,
        tag: "body",
        role: "",
        region: "root",
        depth: 0,
        domPath: "body",
        children: []
      };

    const hoverRules = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }

      if (!rules) continue;

      for (const rule of Array.from(rules)) {
        if (!rule.selectorText || !rule.selectorText.includes(":hover")) {
          continue;
        }

        hoverRules.push({
          selector: rule.selectorText,
          styles: rule.style ? Object.fromEntries(Array.from(rule.style).map((name) => [name, rule.style.getPropertyValue(name)])) : {},
          transition: rule.style ? rule.style.transition || "" : ""
        });
      }
    }

    const ariaRoles = elementIndex.map((el) => el.role).filter(Boolean);
    const headings = elementIndex.filter((el) => el.tag.startsWith("h"));
    const headingLevels = headings.map((el) => Number.parseInt(el.tag.replace("h", ""), 10));
    const headingOrderValid = headingLevels.every((level, index) => index === 0 || level - headingLevels[index - 1] <= 1);

    const altCount = elementIndex.filter((el) => el.tag === "img" && el.attributes.alt).length;
    const imgCount = elementIndex.filter((el) => el.tag === "img").length;

    const scripts = document.scripts ? document.scripts.length : 0;
    const stylesheets = document.styleSheets ? document.styleSheets.length : 0;
    const images = document.images ? document.images.length : 0;

    const performanceEntry = performance.getEntriesByType("navigation")[0];

    return {
      title: document.title || "",
      description: document.querySelector('meta[name="description"]')?.getAttribute("content") || "",
      domTree,
      elementIndex,
      hoverRules,
      tokens: {
        colors: Array.from(colors.keys()),
        fonts: Array.from(fonts.keys()),
        fontSizes: Array.from(fontSizes.keys()),
        spacingScale: Array.from(spacingScale.keys()),
        borderRadiusValues: Array.from(borderRadiusValues.keys()),
        shadows: Array.from(shadows.keys())
      },
      tokenUsage: {
        colors: Object.fromEntries(colors),
        fonts: Object.fromEntries(fonts),
        fontSizes: Object.fromEntries(fontSizes),
        spacingScale: Object.fromEntries(spacingScale),
        borderRadiusValues: Object.fromEntries(borderRadiusValues),
        shadows: Object.fromEntries(shadows)
      },
      accessibility: {
        ariaRoles,
        headingOrderValid,
        headingLevels,
        altCoverageRatio: imgCount === 0 ? 1 : altCount / imgCount,
        landmarkDistribution: ariaRoles
      },
      performance: {
        domNodeCount: elementIndex.length,
        scriptCount: scripts,
        stylesheetCount: stylesheets,
        imageCount: images,
        navigationTiming: performanceEntry
          ? {
              domContentLoaded: performanceEntry.domContentLoadedEventEnd,
              loadEvent: performanceEntry.loadEventEnd,
              responseEnd: performanceEntry.responseEnd
            }
          : {}
      },
      frameworkIndicators: {
        nextjs: !!document.querySelector('#__next'),
        react: !!document.querySelector('[data-reactroot], [data-reactid], #__next'),
        vue: !!document.querySelector('[data-v-app], [data-vue]'),
        svelte: !!document.querySelector('[data-svelte-h]')
      }
    };
  }, route);

  const interactionTargets = snapshot.elementIndex
    .filter((el) => ["button", "a", "input", "select", "textarea"].includes(el.tag))
    .filter((el) => el.visibility?.isVisible)
    .slice(0, 20);

  const interactionStates = [];

  const readStyle = async (selector) =>
    page.evaluate((selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const style = window.getComputedStyle(el);
      return {
        color: style.color,
        backgroundColor: style.backgroundColor,
        transform: style.transform,
        transition: style.transition,
        boxShadow: style.boxShadow
      };
    }, selector);

  for (const target of interactionTargets) {
    const selector = target.selector;
    if (!selector) continue;

    const before = await readStyle(selector);
    try {
      await page.hover(selector);
    } catch {}
    const hover = await readStyle(selector);

    try {
      await page.focus(selector);
    } catch {}
    const focus = await readStyle(selector);

    interactionStates.push({
      selector,
      before,
      hover,
      focus
    });
  }

  return {
    ...snapshot,
    interactionStates,
    metrics: {
      navigationMs: Date.now() - navStarted,
      extractionMs: Date.now() - extractionStarted
    }
  };
}

module.exports = {
  extractPageAtViewport,
  waitForDomQuiet,
  autoScroll
};
