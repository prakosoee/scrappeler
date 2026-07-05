// ponytail: guard against double-listener, but allow re-detection
if (window.__webDataScraperInjected) {
  // Already injected — just re-run detection if asked
} else {
  window.__webDataScraperInjected = true;
}

// Detected data regions
let detectedTables = [];

// --- Detection ---

function detectTables() {
  detectedTables = [];

  // 1. Real <table> elements
  document.querySelectorAll("table").forEach((table) => {
    if (table.rows.length < 2) return;
    const rect = table.getBoundingClientRect();
    if (rect.width < 30 || rect.height < 30) return;

    detectedTables.push({
      type: "table",
      selector: buildSelector(table),
      label: `Table ${detectedTables.length + 1} (${table.rows.length} rows)`,
    });
  });

  // 2. Repeating element patterns
  const containers = findRepeatingContainers();
  containers.forEach((info) => {
    detectedTables.push({
      type: "list",
      selector: info.containerSelector,
      childSelector: info.childSelector,
      label: `List ${detectedTables.length + 1} (${info.count} items)`,
    });
  });

  return detectedTables.map((t, i) => ({ index: i, label: t.label }));
}

function findRepeatingContainers() {
  // ponytail: two-pass approach — first strict (tag+class), then loose (tag-only)
  // This handles both consistent-class sites and dynamic-class sites
  const results = [];
  const seen = new Set();
  const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "BR", "HR", "LINK", "META", "NOSCRIPT", "SVG"]);

  const candidates = document.querySelectorAll("ul, ol, div, section, main, article, nav, aside, footer");

  for (const parent of candidates) {
    // Skip parents that are tiny or invisible
    if (parent.children.length < 2) continue;
    const rect = parent.getBoundingClientRect();
    if (rect.width < 30) continue;

    // Pass 1: group by tag + className (strict)
    // Pass 2: group by tag only (loose fallback)
    for (const mode of ["strict", "loose"]) {
      const groups = {};

      for (const child of parent.children) {
        if (SKIP_TAGS.has(child.tagName)) continue;
        // ponytail: safely get className — SVGAnimatedString guard
        const cn = typeof child.className === "string" ? child.className : "";

        let key;
        if (mode === "strict") {
          key = child.tagName + "|" + cn.trim().split(/\s+/).sort().join(" ");
        } else {
          key = child.tagName;
        }

        if (!groups[key]) groups[key] = [];
        groups[key].push(child);
      }

      for (const [, children] of Object.entries(groups)) {
        if (children.length < 2) continue;

        // At least 2 children must have meaningful text
        const withText = children.filter((c) => c.textContent.trim().length > 5);
        if (withText.length < 2) continue;

        // Build selector
        const containerSel = buildSelector(parent);
        const childTag = children[0].tagName.toLowerCase();
        const cn = typeof children[0].className === "string" ? children[0].className : "";

        let childSelector;
        if (mode === "strict" && cn.trim()) {
          // Use first class only — more resilient than all classes
          const firstClass = cn.trim().split(/\s+/)[0];
          childSelector = `${containerSel} > ${childTag}.${CSS.escape(firstClass)}`;
        } else {
          childSelector = `${containerSel} > ${childTag}`;
        }

        if (seen.has(childSelector)) continue;
        seen.add(childSelector);

        // Verify the selector actually works
        const verified = document.querySelectorAll(childSelector);
        if (verified.length < 2) continue;

        results.push({
          containerSelector: containerSel,
          childSelector,
          count: verified.length,
        });
      }
    }
  }

  // Sort by count descending — biggest patterns first, take top 10
  results.sort((a, b) => b.count - a.count);

  // Deduplicate overlapping results (child selector that's a subset of another)
  const filtered = [];
  for (const r of results) {
    const els = new Set(document.querySelectorAll(r.childSelector));
    const isSubset = filtered.some((f) => {
      const fEls = document.querySelectorAll(f.childSelector);
      let overlap = 0;
      for (const e of fEls) if (els.has(e)) overlap++;
      return overlap > els.size * 0.5;
    });
    if (!isSubset) filtered.push(r);
    if (filtered.length >= 8) break;
  }

  return filtered;
}

function buildSelector(el) {
  if (el.id) return `#${CSS.escape(el.id)}`;

  const path = [];
  let node = el;
  while (node && node !== document.body && node !== document.documentElement) {
    let seg = node.tagName.toLowerCase();
    if (node.id) {
      path.unshift(`#${CSS.escape(node.id)}`);
      break;
    }
    const parent = node.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter((c) => c.tagName === node.tagName);
      if (siblings.length > 1) {
        const idx = siblings.indexOf(node) + 1;
        seg += `:nth-of-type(${idx})`;
      }
    }
    path.unshift(seg);
    node = node.parentElement;
  }
  return path.join(" > ");
}

// --- Extraction ---

function extractData(tableIndex) {
  const info = detectedTables[tableIndex];
  if (!info) return { headers: [], rows: [] };

  if (info.type === "table") {
    return extractFromTable(info.selector);
  } else {
    return extractFromList(info.childSelector);
  }
}

function extractFromTable(selector) {
  const table = document.querySelector(selector);
  if (!table) return { headers: [], rows: [] };

  const headers = [];
  const rows = [];

  const thead = table.querySelector("thead");
  if (thead) {
    thead.querySelectorAll("th, td").forEach((th) => headers.push(th.textContent.trim()));
  }

  const tbody = table.querySelector("tbody") || table;
  const trs = tbody.querySelectorAll("tr");

  trs.forEach((tr, i) => {
    const cells = tr.querySelectorAll("td, th");
    if (!thead && i === 0 && tr.querySelector("th")) {
      cells.forEach((c) => headers.push(c.textContent.trim()));
      return;
    }

    const row = [];
    cells.forEach((cell) => {
      const link = cell.querySelector("a[href]");
      const text = cell.textContent.trim();
      row.push(text);
      // ponytail: if there's a link, add href as next column
      if (link && link.href) row.push(link.href);
    });
    if (row.some((c) => c.length > 0)) rows.push(row);
  });

  if (!headers.length && rows.length) {
    const colCount = Math.max(...rows.map((r) => r.length));
    for (let i = 0; i < colCount; i++) headers.push(`Column ${i + 1}`);
  }

  return { headers, rows };
}

function extractFromList(childSelector) {
  const items = document.querySelectorAll(childSelector);
  if (!items.length) return { headers: [], rows: [] };

  const rows = [];
  const headerSet = new Map();

  items.forEach((item) => {
    const row = [];

    // ponytail: walk all descendant elements, find leaf text nodes
    const allEls = item.querySelectorAll("*");
    allEls.forEach((el) => {
      // Skip containers — only process elements with direct text content
      if (SKIP_TAGS_EXTRACT.has(el.tagName)) return;

      // Check if this element has its own text (not just from children)
      const ownText = getOwnText(el).trim();
      if (!ownText || ownText.length < 1) return;

      // Column key: use className (first class) or tag, or role
      const cn = typeof el.className === "string" ? el.className : "";
      const colKey = cn.trim().split(/\s+/)[0] || el.getAttribute("data-testid") || el.tagName.toLowerCase();

      if (!headerSet.has(colKey)) {
        headerSet.set(colKey, headerSet.size);
      }
      const colIdx = headerSet.get(colKey);

      while (row.length <= colIdx) row.push("");
      row[colIdx] = row[colIdx] ? row[colIdx] + " | " + ownText : ownText;
    });

    // Also grab any links
    const links = item.querySelectorAll("a[href]");
    if (links.length) {
      const linkKey = "__links";
      if (!headerSet.has(linkKey)) headerSet.set(linkKey, headerSet.size);
      const colIdx = headerSet.get(linkKey);
      while (row.length <= colIdx) row.push("");
      row[colIdx] = Array.from(links).map((a) => a.href).filter(Boolean).join(", ");
    }

    if (row.some((c) => c && c.length > 0)) rows.push(row);
  });

  // Rename __links header
  const headers = Array.from(headerSet.keys()).map((k) => (k === "__links" ? "Links" : k));

  // Normalize row lengths
  const maxCols = headers.length;
  rows.forEach((row) => {
    while (row.length < maxCols) row.push("");
  });

  return { headers, rows };
}

const SKIP_TAGS_EXTRACT = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "PATH", "CIRCLE", "RECT", "LINE", "POLYGON", "POLYLINE", "ELLIPSE", "G", "DEFS", "CLIPPATH", "USE", "SYMBOL", "IMAGE"]);

function getOwnText(el) {
  // Return only the text directly owned by this element, not its children's text
  let text = "";
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.textContent;
    }
  }
  return text;
}

// --- Load More / Pagination ---

// ponytail: common button labels across EN/ID/ES/PT — covers 90% of sites
const LOAD_MORE_PATTERNS = [
  // English
  /^load\s*more$/i, /^show\s*more$/i, /^see\s*more$/i, /^view\s*more$/i,
  /^more$/i, /^next$/i, /^next\s*page$/i, /^show\s*all$/i, /^view\s*all$/i,
  /^see\s*all$/i, /^load\s*more\s*reviews?$/i, /^show\s*more\s*reviews?$/i,
  // Indonesian
  /^muat\s*(lebih|lagi)$/i, /^lanjutkan$/i, /^selengkapnya$/i,
  /^tampilkan\s*(lagi|semua|lebih)$/i, /^lihat\s*(semua|lagi|selengkapnya)$/i,
  /^berikutnya$/i, /^selanjutnya$/i, /^lebih\s*banyak$/i,
  // Pagination arrows
  /^[>›»→]$/, /^\s*›\s*$/,
];

function findLoadMoreButton() {
  // Search buttons, links, and clickable divs/spans
  const clickables = document.querySelectorAll(
    'button, a, [role="button"], [onclick], input[type="button"], input[type="submit"]'
  );

  for (const el of clickables) {
    // Skip invisible elements
    const rect = el.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) continue;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") continue;

    // Check text content
    const text = (el.textContent || "").trim();
    const ariaLabel = (el.getAttribute("aria-label") || "").trim();
    const title = (el.getAttribute("title") || "").trim();

    const candidates = [text, ariaLabel, title].filter(Boolean);

    for (const candidate of candidates) {
      if (LOAD_MORE_PATTERNS.some((pat) => pat.test(candidate))) {
        return el;
      }
    }
  }

  return null;
}

async function clickLoadMore() {
  const btn = findLoadMoreButton();
  if (!btn) return { success: false, method: "none" };

  // Scroll button into view first
  btn.scrollIntoView({ behavior: "smooth", block: "center" });
  await new Promise((r) => setTimeout(r, 300));

  // Click it
  btn.click();

  // Wait for new content to load
  await new Promise((r) => setTimeout(r, 2000));

  return { success: true, method: "button", label: (btn.textContent || "").trim().slice(0, 30) };
}

// --- Scrolling ---

let noChangeCount = 0;

async function doScroll() {
  const prevHeight = document.documentElement.scrollHeight;

  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });

  await new Promise((r) => setTimeout(r, 1500));

  const newHeight = document.documentElement.scrollHeight;

  if (newHeight === prevHeight) {
    // ponytail: scroll didn't work — try clicking a "load more" button
    const clickResult = await clickLoadMore();
    if (clickResult.success) {
      noChangeCount = 0;
      return { success: true, method: "button", label: clickResult.label };
    }

    noChangeCount++;
    if (noChangeCount >= 3) {
      return { success: false };
    }
  } else {
    noChangeCount = 0;
  }

  return { success: true, method: "scroll" };
}

// --- Message handler ---
// ponytail: remove old listener on re-injection to avoid dupes
if (window.__webDataScraperListener) {
  chrome.runtime.onMessage.removeListener(window.__webDataScraperListener);
}

window.__webDataScraperListener = (msg, sender, sendResponse) => {
  switch (msg.action) {
    case "detect": {
      const tables = detectTables();
      sendResponse({ tables });
      return true;
    }
    case "extract": {
      const data = extractData(msg.tableIndex || 0);
      sendResponse(data);
      return true;
    }
    case "scroll": {
      doScroll().then((result) => sendResponse(result));
      return true;
    }
    case "clickMore": {
      clickLoadMore().then((result) => sendResponse(result));
      return true;
    }
    case "hasLoadMore": {
      const btn = findLoadMoreButton();
      sendResponse({ found: !!btn, label: btn ? (btn.textContent || "").trim().slice(0, 30) : null });
      return true;
    }
  }
};

chrome.runtime.onMessage.addListener(window.__webDataScraperListener);
