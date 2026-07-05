// ponytail: all popup logic in one file, no modules needed for this size

const $ = (id) => document.getElementById(id);

const els = {
  tableSelect: $("tableSelect"),
  refreshBtn: $("refreshBtn"),
  infiniteScroll: $("infiniteScroll"),
  minDelay: $("minDelay"),
  maxDelay: $("maxDelay"),
  crawlBtn: $("crawlBtn"),
  statsPanel: $("statsPanel"),
  pagesScraped: $("pagesScraped"),
  rowsCollected: $("rowsCollected"),
  rowsLastPage: $("rowsLastPage"),
  workingTime: $("workingTime"),
  rowCount: $("rowCount"),
  tableContainer: $("tableContainer"),
  csvBtn: $("csvBtn"),
  xlsxBtn: $("xlsxBtn"),
  copyBtn: $("copyBtn"),
};

let currentData = { headers: [], rows: [] };
let isCrawling = false;
let timerInterval = null;

// --- Init ---

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  // Request init from background
  chrome.runtime.sendMessage({ action: "init", tabId: tab.id });

  // Also get current state (in case popup was reopened mid-crawl)
  chrome.runtime.sendMessage({ action: "getState" }, (state) => {
    if (state) updateUI(state);
  });
}

// --- State updates from background ---

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.action === "stateUpdate") {
    updateUI(msg);
  }
});

function updateUI(state) {
  // Tables dropdown
  if (state.detectedTables && state.detectedTables.length) {
    els.tableSelect.innerHTML = "";
    state.detectedTables.forEach((t) => {
      const opt = document.createElement("option");
      opt.value = t.index;
      opt.textContent = t.label;
      if (t.index === state.selectedTableIndex) opt.selected = true;
      els.tableSelect.appendChild(opt);
    });
  } else if (!state.detectedTables || !state.detectedTables.length) {
    els.tableSelect.innerHTML = '<option value="">No data found on this page</option>';
  }

  // Data
  if (state.data) {
    currentData = state.data;
    renderTable(state.data);
    const hasData = state.data.rows && state.data.rows.length > 0;
    els.csvBtn.disabled = !hasData;
    els.xlsxBtn.disabled = !hasData;
    els.copyBtn.disabled = !hasData;
  }

  // Stats
  if (state.stats) {
    els.pagesScraped.textContent = state.stats.pagesScraped || 0;
    els.rowsCollected.textContent = state.stats.rowsCollected || 0;
    els.rowsLastPage.textContent = state.stats.rowsLastPage || 0;
  }

  // Crawl state
  if (state.isCrawling !== undefined) {
    isCrawling = state.isCrawling;
    updateCrawlButton();

    if (isCrawling && !timerInterval && state.stats && state.stats.startTime) {
      startTimer(state.stats.startTime);
    } else if (!isCrawling && timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }
}

// --- Table rendering ---

function renderTable(data) {
  if (!data.headers.length && !data.rows.length) {
    els.tableContainer.innerHTML = '<p class="placeholder">No data detected yet</p>';
    els.rowCount.textContent = "0 rows";
    return;
  }

  const maxPreview = 50; // ponytail: only preview first 50 rows in popup
  const rows = data.rows.slice(0, maxPreview);

  let html = '<table class="data-table"><thead><tr>';
  data.headers.forEach((h, i) => {
    html += `<th>
      <span class="col-header">
        <span title="${escapeHtml(h)}">${truncate(h, 20)}</span>
        <button class="delete-col" data-col="${i}" title="Remove column">&times;</button>
      </span>
    </th>`;
  });
  html += "</tr></thead><tbody>";

  rows.forEach((row) => {
    html += "<tr>";
    data.headers.forEach((_, i) => {
      html += `<td title="${escapeHtml(row[i] || "")}">${escapeHtml(truncate(row[i] || "", 40))}</td>`;
    });
    html += "</tr>";
  });
  html += "</tbody></table>";

  if (data.rows.length > maxPreview) {
    html += `<p class="placeholder" style="padding:8px;font-size:11px;">Showing ${maxPreview} of ${data.rows.length} rows</p>`;
  }

  els.tableContainer.innerHTML = html;
  els.rowCount.textContent = `${data.rows.length} rows`;

  // Delete column handlers
  els.tableContainer.querySelectorAll(".delete-col").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const colIdx = parseInt(btn.dataset.col);
      chrome.runtime.sendMessage({ action: "deleteColumn", columnIndex: colIdx });
    });
  });
}

// --- Controls ---

els.tableSelect.addEventListener("change", () => {
  const idx = parseInt(els.tableSelect.value);
  if (!isNaN(idx)) {
    chrome.runtime.sendMessage({ action: "selectTable", tableIndex: idx });
  }
});

els.refreshBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    chrome.runtime.sendMessage({ action: "init", tabId: tab.id });
  }
});

els.crawlBtn.addEventListener("click", () => {
  if (isCrawling) {
    chrome.runtime.sendMessage({ action: "stopCrawl" });
  } else {
    const settings = {
      infiniteScroll: els.infiniteScroll.checked,
      minDelay: parseFloat(els.minDelay.value) || 1,
      maxDelay: parseFloat(els.maxDelay.value) || 3,
    };
    chrome.runtime.sendMessage({ action: "startCrawl", settings });
    els.statsPanel.classList.remove("hidden");
  }
});

function updateCrawlButton() {
  if (isCrawling) {
    els.crawlBtn.innerHTML = `
      <svg class="btn-icon-inline crawling-pulse" viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
        <rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>
      </svg>
      Stop Crawling`;
    els.crawlBtn.classList.add("crawling");
    els.statsPanel.classList.remove("hidden");
  } else {
    els.crawlBtn.innerHTML = `
      <svg class="btn-icon-inline" viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
        <polygon points="5,3 19,12 5,21"/>
      </svg>
      Start Crawling`;
    els.crawlBtn.classList.remove("crawling");
  }
}

// --- Timer ---

function startTimer(startTime) {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const mins = String(Math.floor(elapsed / 60)).padStart(2, "0");
    const secs = String(elapsed % 60).padStart(2, "0");
    els.workingTime.textContent = `${mins}:${secs}`;
  }, 1000);
}

// --- Export ---

els.csvBtn.addEventListener("click", () => {
  if (!currentData.rows.length) return;
  const csv = dataToCSV(currentData);
  downloadFile(csv, "scraped_data.csv", "text/csv");
});

els.xlsxBtn.addEventListener("click", () => {
  if (!currentData.rows.length || typeof XLSX === "undefined") return;
  const ws = XLSX.utils.aoa_to_sheet([currentData.headers, ...currentData.rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, "scraped_data.xlsx");
});

els.copyBtn.addEventListener("click", () => {
  if (!currentData.rows.length) return;
  const tsv = [currentData.headers.join("\t"), ...currentData.rows.map((r) => r.join("\t"))].join("\n");
  navigator.clipboard.writeText(tsv).then(() => {
    const original = els.copyBtn.textContent;
    els.copyBtn.textContent = "✓ Copied!";
    setTimeout(() => {
      els.copyBtn.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>
        </svg>
        COPY ALL`;
    }, 1500);
  });
});

// ponytail: native CSV — no PapaParse needed
function dataToCSV(data) {
  const escape = (val) => {
    const s = String(val || "");
    return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [data.headers.map(escape).join(",")];
  data.rows.forEach((row) => lines.push(row.map(escape).join(",")));
  return lines.join("\n");
}

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename, saveAs: true });
}

// --- Helpers ---

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function truncate(str, max) {
  return str && str.length > max ? str.slice(0, max) + "…" : str || "";
}

// Go
init();
