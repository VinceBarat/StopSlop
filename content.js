// content.js — StopSlop content script for LinkedIn
// Scans the feed, removes ads, and flags AI-generated posts

(() => {
  "use strict";

  console.log("[StopSlop] Content script loaded on", window.location.href);

  // ============================
  // STATE
  // ============================
  let sensitivity = 0; // 0=off, 1=highlight, 2=hide>50%, 3=hide>25%
  let apiKey = "";
  const analyzed = new Map(); // postId → { score, signals }
  const pending = new Set();  // postIds currently being analyzed
  let postCounter = 0;

  // ============================
  // INIT
  // ============================
  async function init() {
    const settings = await sendMessage({ type: "GET_SETTINGS" });
    sensitivity = settings.sensitivity ?? 0;
    apiKey = settings.apiKey ?? "";

    console.log("[StopSlop] Initialized — sensitivity:", sensitivity, "apiKey:", apiKey ? "set" : "missing");

    // Listen for settings changes from popup
    chrome.storage.onChanged.addListener((changes) => {
      if (changes.sensitivity) {
        sensitivity = changes.sensitivity.newValue;
        console.log("[StopSlop] Sensitivity changed to", sensitivity);
        reapplyAll();
      }
      if (changes.apiKey) {
        apiKey = changes.apiKey.newValue;
      }
    });

    // Initial scan
    scanFeed();

    // Observe for new posts loaded via infinite scroll
    const observer = new MutationObserver(debounce(scanFeed, 500));
    const feedContainer = document.querySelector("main") || document.body;
    observer.observe(feedContainer, { childList: true, subtree: true });
  }

  // ============================
  // FEED SCANNING
  // ============================
  function getFeedItems() {
    // LinkedIn 2025/2026: feed posts are div[role="listitem"] inside main
    const items = document.querySelectorAll('main div[role="listitem"]');
    if (items.length > 0) return items;

    // Fallback: legacy selectors
    return document.querySelectorAll(
      ".feed-shared-update-v2, .occludable-update"
    );
  }

  function scanFeed() {
    const feedItems = getFeedItems();

    let newCount = 0;
    feedItems.forEach((item) => {
      if (item.dataset.stopslopId) return;

      const postId = "sp_" + (++postCounter);
      item.dataset.stopslopId = postId;
      newCount++;

      // 1) Check if it's a promoted/ad post — always remove
      if (isPromotedPost(item)) {
        item.classList.add("stopslop-ad-removed");
        console.log("[StopSlop] Ad removed:", postId);
        return;
      }

      // 2) If sensitivity is off, skip analysis
      if (sensitivity === 0) return;

      // 3) Extract text and analyze
      const text = extractPostText(item);
      if (!text || text.length < 30) return;

      analyzeAndApply(item, postId, text);
    });

    if (newCount > 0) {
      console.log("[StopSlop] Scanned " + newCount + " new posts (" + feedItems.length + " total in DOM)");
    }
  }

  // ============================
  // PROMOTED POST DETECTION
  // ============================
  function isPromotedPost(item) {
    // Walk all text nodes for exact promo labels
    const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
    var node;
    while (node = walker.nextNode()) {
      var t = node.textContent.trim();
      if (/^(Promoted|Sponsorisé|Sponsored|Gesponsert|Promovido|Promosso|Contenu\s+sponsorisé)$/i.test(t)) {
        return true;
      }
    }
    return false;
  }

  // ============================
  // TEXT EXTRACTION
  // ============================
  function extractPostText(item) {
    // Strategy 1: find spans with dir="ltr" containing substantial text
    var dirSpans = item.querySelectorAll('span[dir="ltr"]');
    var bestText = "";
    dirSpans.forEach(function(span) {
      var t = span.innerText.trim();
      if (t.length > bestText.length && t.length > 40) {
        bestText = t;
      }
    });
    if (bestText.length > 50) return bestText;

    // Strategy 2: collect <p> and <span> blocks with meaningful content
    var blocks = item.querySelectorAll("p, span");
    var collected = [];
    blocks.forEach(function(el) {
      var t = el.innerText.trim();
      if (t.length > 40 && !/^(Like|Comment|Repost|Send|Share|Follow|\d+ comments?|\d+ likes?)$/i.test(t)) {
        collected.push(t);
      }
    });

    if (collected.length > 0) {
      var unique = [];
      var seen = new Set();
      collected.forEach(function(t) {
        if (!seen.has(t)) { seen.add(t); unique.push(t); }
      });
      unique.sort(function(a, b) { return b.length - a.length; });
      return unique[0];
    }

    // Strategy 3: fallback — first substantial paragraph from innerText
    var fullText = item.innerText || "";
    var paragraphs = fullText.split(/\n\n+/).filter(function(p) { return p.trim().length > 50; });
    if (paragraphs.length > 0) return paragraphs[0].trim();

    return "";
  }

  // ============================
  // ANALYSIS + STYLING
  // ============================
  async function analyzeAndApply(item, postId, text) {
    if (pending.has(postId) || analyzed.has(postId)) {
      if (analyzed.has(postId)) applyStyle(item, analyzed.get(postId));
      return;
    }

    pending.add(postId);
    item.classList.add("stopslop-analyzing");

    try {
      var result = await sendMessage({
        type: "ANALYZE_POST",
        text: text,
        postId: postId
      });

      if (result.error) {
        console.warn("[StopSlop] Error for " + postId + ":", result.error);
        item.classList.remove("stopslop-analyzing");
        pending.delete(postId);
        return;
      }

      console.log("[StopSlop] " + postId + ": score=" + result.score, result.signals);
      analyzed.set(postId, result);
      pending.delete(postId);
      item.classList.remove("stopslop-analyzing");
      applyStyle(item, result);
    } catch (err) {
      console.error("[StopSlop]", err);
      item.classList.remove("stopslop-analyzing");
      pending.delete(postId);
    }
  }

  function applyStyle(item, result) {
    var score = result.score;
    var signals = result.signals;

    item.classList.remove(
      "stopslop-highlight",
      "stopslop-score-low", "stopslop-score-mid", "stopslop-score-high",
      "stopslop-hidden"
    );
    removeBadge(item);

    if (sensitivity === 0) return;

    if (sensitivity === 1) {
      addHighlight(item, score, signals);
      return;
    }

    if (sensitivity === 2) {
      if (score > 50) {
        item.classList.add("stopslop-hidden");
      } else if (score > 0) {
        addHighlight(item, score, signals);
      }
      return;
    }

    if (sensitivity === 3) {
      if (score > 25) {
        item.classList.add("stopslop-hidden");
      }
      return;
    }
  }

  function addHighlight(item, score, signals) {
    // Don't show anything below 25%
    if (score < 25) return;

    item.classList.add("stopslop-highlight");

    if (score >= 66) {
      item.classList.add("stopslop-score-high");
    } else if (score >= 40) {
      item.classList.add("stopslop-score-mid");
    } else {
      item.classList.add("stopslop-score-low");
    }

    addBadge(item, score, signals);
  }

  // ============================
  // BADGE / TOOLTIP
  // ============================
  function addBadge(item, score, signals) {
    removeBadge(item);

    var cs = getComputedStyle(item);
    if (cs.position === "static") item.style.position = "relative";

    var badge = document.createElement("div");
    badge.className = "stopslop-badge";
    badge.textContent = "\uD83E\uDD16 " + score + "%";

    if (signals && signals.length > 0) {
      var tooltip = document.createElement("div");
      tooltip.className = "stopslop-tooltip";
      var header = document.createElement("strong");
      header.style.cssText = "color:#fff;display:block;margin-bottom:3px";
      header.textContent = "StopSlop signals";
      tooltip.appendChild(header);

      signals.slice(0, 4).forEach(function(s) {
        var span = document.createElement("span");
        span.className = "stopslop-tooltip-signal";
        span.textContent = s;
        tooltip.appendChild(span);
      });

      badge.appendChild(tooltip);
    }

    item.appendChild(badge);
  }

  function removeBadge(item) {
    var existing = item.querySelector(".stopslop-badge");
    if (existing) existing.remove();
  }

  // ============================
  // REAPPLY ALL (on settings change)
  // ============================
  function reapplyAll() {
    document.querySelectorAll("[data-stopslop-id]").forEach(function(item) {
      var postId = item.dataset.stopslopId;

      if (isPromotedPost(item)) {
        item.classList.add("stopslop-ad-removed");
        return;
      }

      if (sensitivity === 0) {
        item.classList.remove(
          "stopslop-highlight", "stopslop-hidden",
          "stopslop-score-low", "stopslop-score-mid", "stopslop-score-high",
          "stopslop-analyzing"
        );
        removeBadge(item);
        return;
      }

      if (analyzed.has(postId)) {
        applyStyle(item, analyzed.get(postId));
      } else {
        var text = extractPostText(item);
        if (text && text.length >= 30) {
          analyzeAndApply(item, postId, text);
        }
      }
    });
  }

  // ============================
  // STATS (from popup)
  // ============================
  chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
    if (msg.type === "GET_STATS") {
      var scanned = analyzed.size;
      var flagged = 0;
      analyzed.forEach(function(r) { if (r.score > 25) flagged++; });
      var ads = document.querySelectorAll(".stopslop-ad-removed").length;
      sendResponse({ scanned: scanned, flagged: flagged, ads: ads });
    }
  });

  // ============================
  // HELPERS
  // ============================
  function sendMessage(msg) {
    return new Promise(function(resolve) {
      chrome.runtime.sendMessage(msg, function(resp) {
        resolve(resp || {});
      });
    });
  }

  function debounce(fn, ms) {
    var timer;
    return function() {
      var args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function() { fn.apply(null, args); }, ms);
    };
  }

  // ============================
  // GO
  // ============================
  init();
})();
