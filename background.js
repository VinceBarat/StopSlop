// background.js — StopSlop service worker
// Handles Claude API calls for AI detection

const CLAUDE_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-haiku-4-5-20251001";

const SYSTEM_PROMPT = `You are an AI content detector specialized in LinkedIn posts. Analyze the provided text and estimate the probability (0-100) that it was written or substantially assisted by an AI language model.

Look for these signals:
- Generic motivational framing ("I'm thrilled to announce...", "Here's what I learned...")
- Excessive emoji usage in a structured pattern (🚀, 💡, ✅, etc.)
- Listicle-style formatting with numbered takeaways
- Overly polished, buzzword-heavy corporate language
- "Agree?" or single-word closing lines designed for engagement
- Repetitive sentence structures (anaphora used artificially)
- Lack of genuine personal specificity — vague "lessons" without real detail
- Broetry: very short paragraphs, one sentence per line, artificially dramatic pacing
- Humblebrags wrapped in pseudo-vulnerability
- Perfect grammar with no colloquialisms or personality

Also consider signals of HUMAN writing:
- Genuine typos or informal grammar
- Highly specific anecdotes with real names, dates, places
- Unpolished opinions or controversial takes
- Natural conversational tone, slang, humor
- Messy structure that doesn't follow a template

Respond ONLY with a JSON object, nothing else:
{"score": <integer 0-100>, "signals": ["<brief signal 1>", "<brief signal 2>"]}

Where score is your confidence (0 = certainly human, 100 = certainly AI).`;

// Listen for messages from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "ANALYZE_POST") {
    analyzePost(message.text, message.postId)
      .then(sendResponse)
      .catch(err => sendResponse({ error: err.message }));
    return true; // keep channel open for async
  }

  if (message.type === "GET_SETTINGS") {
    chrome.storage.local.get(
      { sensitivity: 0, apiKey: "" },
      (data) => sendResponse(data)
    );
    return true;
  }

  if (message.type === "SAVE_SETTINGS") {
    chrome.storage.local.set(message.settings, () => sendResponse({ ok: true }));
    return true;
  }
});

// Rate limiting: max 2 concurrent requests, stop on billing errors
let activeRequests = 0;
const MAX_CONCURRENT = 2;
const queue = [];
let billingError = false;

function processQueue() {
  while (queue.length > 0 && activeRequests < MAX_CONCURRENT && !billingError) {
    const next = queue.shift();
    runAnalysis(next.text, next.postId, next.resolve);
  }
}

async function analyzePost(text, postId) {
  if (billingError) {
    return { error: "NO_CREDITS" };
  }

  return new Promise(function(resolve) {
    queue.push({ text: text, postId: postId, resolve: resolve });
    processQueue();
  });
}

async function runAnalysis(text, postId, resolve) {
  activeRequests++;

  const { apiKey } = await chrome.storage.local.get({ apiKey: "" });

  if (!apiKey) {
    activeRequests--;
    processQueue();
    return resolve({ error: "NO_API_KEY" });
  }

  // Truncate very long posts to save tokens
  const truncated = text.length > 1500 ? text.slice(0, 1500) + "\u2026" : text;

  try {
    const response = await fetch(CLAUDE_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 300,
        system: SYSTEM_PROMPT,
        messages: [
          { role: "user", content: "Analyze this LinkedIn post:\n\n" + truncated }
        ]
      })
    });

    if (!response.ok) {
      const errBody = await response.text();
      console.error("[StopSlop] API error:", response.status, errBody);

      // Stop all requests on billing/auth errors
      if (response.status === 400 && errBody.indexOf("credit balance") !== -1) {
        billingError = true;
        queue.length = 0;
        console.error("[StopSlop] No credits — pausing all analysis. Reload after adding credits.");
      }

      activeRequests--;
      processQueue();
      return resolve({ error: "API_ERROR_" + response.status });
    }

    const data = await response.json();
    const raw = (data.content && data.content[0] && data.content[0].text) || "";
    console.log("[StopSlop] Raw response for " + postId + ":", raw);

    // Parse JSON from response — handle truncated output gracefully
    var cleaned = raw.replace(/```json|```/g, "").trim();
    var result;

    try {
      result = JSON.parse(cleaned);
    } catch (parseErr) {
      // Try to extract score with regex if JSON is malformed/truncated
      var scoreMatch = cleaned.match(/"score"\s*:\s*(\d+)/);
      if (scoreMatch) {
        var signalsMatch = cleaned.match(/"signals"\s*:\s*\[([^\]]*)/);
        var signals = [];
        if (signalsMatch) {
          var sigStr = signalsMatch[1];
          var sigParts = sigStr.match(/"([^"]+)"/g);
          if (sigParts) {
            signals = sigParts.map(function(s) { return s.replace(/"/g, ""); });
          }
        }
        result = { score: parseInt(scoreMatch[1]), signals: signals };
      } else {
        console.error("[StopSlop] Cannot parse response:", cleaned);
        activeRequests--;
        processQueue();
        return resolve({ error: "PARSE_ERROR" });
      }
    }

    activeRequests--;
    processQueue();
    return resolve({
      postId: postId,
      score: Math.max(0, Math.min(100, result.score)),
      signals: result.signals || []
    });
  } catch (err) {
    console.error("[StopSlop] Analysis failed:", err);
    activeRequests--;
    processQueue();
    return resolve({ error: err.message });
  }
}
