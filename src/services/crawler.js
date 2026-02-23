const { getBrowser } = require("./browserPool");
const { extractPageAtViewport } = require("./pageExtractor");

function normalizePath(url) {
  const parsed = new URL(url);
  const path = parsed.pathname.replace(/\/$/, "") || "/";
  return path;
}

async function collectInternalLinks(page, origin) {
  return page.evaluate((origin) => {
    const links = Array.from(document.querySelectorAll("a[href]"));
    const urls = [];

    for (const link of links) {
      try {
        const url = new URL(link.getAttribute("href"), origin);
        if (url.origin !== origin) continue;
        url.hash = "";
        url.search = "";
        urls.push(url.toString());
      } catch {
        continue;
      }
    }

    return Array.from(new Set(urls));
  }, origin);
}

async function crawlSite({ url, viewport, responsive, maxDepth, maxPages, breakpoints }) {
  const origin = new URL(url).origin;
  const browser = await getBrowser();

  const queue = [{ url, depth: 0 }];
  const visited = new Set();
  const pages = [];
  const siteMap = [];

  while (queue.length && pages.length < maxPages) {
    const current = queue.shift();
    if (!current) break;

    const normalized = normalizePath(current.url);
    if (visited.has(normalized)) continue;
    visited.add(normalized);

    const context = await browser.newContext({ viewport });
    const page = await context.newPage();

    try {
      const pageData = await extractPageAtViewport(page, {
        url: current.url,
        route: normalized,
        viewport
      });

      const links = await collectInternalLinks(page, origin);
      siteMap.push({ route: normalized, links });

      const responsiveData = {};
      if (responsive && breakpoints) {
        for (const [key, bp] of Object.entries(breakpoints)) {
          const bpContext = await browser.newContext({ viewport: bp });
          const bpPage = await bpContext.newPage();
          try {
            responsiveData[key] = await extractPageAtViewport(bpPage, {
              url: current.url,
              route: normalized,
              viewport: bp
            });
          } finally {
            await bpContext.close();
          }
        }
      }

      pages.push({
        route: normalized,
        url: current.url,
        depth: current.depth,
        base: pageData,
        responsive: responsiveData
      });

      if (current.depth < maxDepth) {
        for (const link of links) {
          const nextPath = normalizePath(link);
          if (!visited.has(nextPath)) {
            queue.push({ url: link, depth: current.depth + 1 });
          }
        }
      }
    } finally {
      await context.close();
    }
  }

  return { pages, siteMap };
}

module.exports = { crawlSite, normalizePath };
