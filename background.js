// ponytail: minimal state machine — only what's needed to survive popup close/reopen

let state = {
  isCrawling: false,
  tabId: null,
  settings: { infiniteScroll: false, minDelay: 1, maxDelay: 3 },
  stats: { pagesScraped: 0, rowsCollected: 0, rowsLastPage: 0, startTime: null },
  data: { headers: [], rows: [] },
  detectedTables: [],
  selectedTableIndex: 0,
};

function resetStats() {
  state.stats = { pagesScraped: 0, rowsCollected: 0, rowsLastPage: 0, startTime: null };
}

function randomDelay() {
  const { minDelay, maxDelay } = state.settings;
  return (Math.random() * (maxDelay - minDelay) + minDelay) * 1000;
}

// Send message to content script
function sendToContent(action, payload = {}) {
  if (!state.tabId) return Promise.reject("No tab");
  return chrome.tabs.sendMessage(state.tabId, { action, ...payload });
}

// Relay state to popup
function sendStateToPopup() {
  chrome.runtime.sendMessage({
    action: "stateUpdate",
    isCrawling: state.isCrawling,
    stats: state.stats,
    data: state.data,
    detectedTables: state.detectedTables,
    selectedTableIndex: state.selectedTableIndex,
  }).catch(() => {}); // ponytail: popup might be closed, ignore
}

async function crawlLoop() {
  if (!state.isCrawling) return;

  try {
    const result = await sendToContent("scroll");
    if (!result || !result.success) {
      // No more content to load, stop
      state.isCrawling = false;
      sendStateToPopup();
      return;
    }

    // Wait random delay
    await new Promise(r => setTimeout(r, randomDelay()));

    // Extract data after scroll
    const extracted = await sendToContent("extract", {
      tableIndex: state.selectedTableIndex,
    });

    if (extracted && extracted.rows) {
      const newRows = extracted.rows.filter(row => {
        // ponytail: dedupe by joining row values — simple, works for text data
        const key = row.join("|||");
        return !state.data.rows.some(existing => existing.join("|||") === key);
      });

      state.stats.rowsLastPage = newRows.length;
      state.data.rows.push(...newRows);
      state.stats.rowsCollected = state.data.rows.length;
      state.stats.pagesScraped++;
      if (extracted.headers && extracted.headers.length) {
        state.data.headers = extracted.headers;
      }
    }

    sendStateToPopup();

    // Continue if still crawling
    if (state.isCrawling) {
      // ponytail: recursive setTimeout instead of setInterval — no overlapping
      setTimeout(() => crawlLoop(), randomDelay());
    }
  } catch (err) {
    console.error("Crawl error:", err);
    state.isCrawling = false;
    sendStateToPopup();
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg.action) {
    case "init": {
      // Popup opened — inject content script and detect tables
      state.tabId = msg.tabId;
      chrome.scripting.executeScript({
        target: { tabId: state.tabId },
        files: ["content.js"],
      }).then(() => {
        return sendToContent("detect");
      }).then(result => {
        if (result && result.tables) {
          state.detectedTables = result.tables;
          state.selectedTableIndex = 0;
          // Auto-extract first table
          return sendToContent("extract", { tableIndex: 0 });
        }
      }).then(extracted => {
        if (extracted) {
          state.data.headers = extracted.headers || [];
          state.data.rows = extracted.rows || [];
          state.stats.rowsCollected = state.data.rows.length;
        }
        sendStateToPopup();
      }).catch(err => {
        console.error("Init error:", err);
        sendStateToPopup();
      });
      sendResponse({ ok: true });
      return true;
    }

    case "selectTable": {
      state.selectedTableIndex = msg.tableIndex;
      sendToContent("extract", { tableIndex: msg.tableIndex }).then(extracted => {
        if (extracted) {
          state.data.headers = extracted.headers || [];
          state.data.rows = extracted.rows || [];
          state.stats.rowsCollected = state.data.rows.length;
          resetStats();
        }
        sendStateToPopup();
      });
      sendResponse({ ok: true });
      return true;
    }

    case "startCrawl": {
      state.settings = msg.settings || state.settings;
      state.isCrawling = true;
      state.stats.startTime = Date.now();
      resetStats();
      // Keep existing data from initial extract
      state.stats.rowsCollected = state.data.rows.length;
      crawlLoop();
      sendStateToPopup();
      sendResponse({ ok: true });
      return true;
    }

    case "stopCrawl": {
      state.isCrawling = false;
      sendStateToPopup();
      sendResponse({ ok: true });
      return true;
    }

    case "getState": {
      sendResponse({
        isCrawling: state.isCrawling,
        stats: state.stats,
        data: state.data,
        detectedTables: state.detectedTables,
        selectedTableIndex: state.selectedTableIndex,
      });
      return true;
    }

    case "deleteColumn": {
      const idx = msg.columnIndex;
      if (state.data.headers.length > idx) {
        state.data.headers.splice(idx, 1);
      }
      state.data.rows = state.data.rows.map(row => {
        const r = [...row];
        r.splice(idx, 1);
        return r;
      });
      sendStateToPopup();
      sendResponse({ ok: true });
      return true;
    }
  }
});
