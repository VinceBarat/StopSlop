# 🛑 StopSlop

**An AI content detector for LinkedIn. Like uBlock Origin, but for AI-generated slop.**

StopSlop is a Chrome extension that uses Claude's API to analyze your LinkedIn feed in real time, flagging and filtering posts that were likely written by AI. It also kills all promoted posts and ads — always, regardless of settings.

![Chrome](https://img.shields.io/badge/Chrome-Extension-4285F4?logo=googlechrome&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-34A853)
![Claude API](https://img.shields.io/badge/Powered%20by-Claude%20Haiku-cc785c)

---

## How it works

Every post in your LinkedIn feed is sent to Claude Haiku 4.5 for analysis. The model evaluates the text against known AI-writing patterns and returns a confidence score (0-100%). Posts scoring above 25% get flagged with a visible badge; below that, they're left alone.

### AI detection signals

**Raises the score (AI-like):**
- Generic motivational framing ("I'm thrilled to announce...")
- Structured emoji patterns (🚀💡✅)
- Listicle-style numbered takeaways
- Broetry — one sentence per line, dramatic pacing
- Buzzword-heavy corporate language with no substance
- Engagement bait closers ("Agree?", "Thoughts?")
- Humblebrags wrapped in fake vulnerability
- Perfect grammar with zero personality

**Lowers the score (human-like):**
- Real typos and informal grammar
- Specific anecdotes with actual names, dates, places
- Unpolished opinions or genuinely controversial takes
- Natural conversational tone, slang, humor
- Messy structure that doesn't follow a template

---

## Features

### 4-level sensitivity slider

| Level | Name | Behavior |
|-------|------|----------|
| 0 | **Off** | No AI detection. Ads are still removed. |
| 1 | **Flag** | Posts are highlighted by AI likelihood — light red (25-50%) to vivid red (>66%). Nothing is hidden. |
| 2 | **Filter** | Posts above 50% suspicion are hidden entirely. Posts between 25-50% are highlighted. |
| 3 | **Strict** | All posts above 25% suspicion are hidden. |

### Always-on ad removal

Promoted posts, sponsored content, and ads are removed from your feed at all sensitivity levels — including when the slider is set to Off. Detection works in multiple languages (English, French, German, Spanish, Italian).

### Score badges

Each flagged post gets a badge showing the AI probability score. Hover over it to see the specific signals that were detected.

### Rate limiting

API calls are queued with a maximum of 2 concurrent requests to avoid hammering the API. If a billing error is detected, all analysis stops automatically until you reload.

---

## Installation

### 1. Download the extension

Clone this repo or download and extract the ZIP:

```bash
git clone https://github.com/YOUR_USERNAME/stopslop.git
```

### 2. Load in Chrome

1. Open `chrome://extensions/`
2. Enable **Developer mode** (toggle in the top-right corner)
3. Click **Load unpacked**
4. Select the `stopslop` folder

### 3. Get an Anthropic API key

1. Go to [console.anthropic.com](https://console.anthropic.com)
2. Add credits to your account (Settings → Billing) — $5 is more than enough
3. Create an API key (Settings → API Keys)
4. Make sure the key is in a workspace that has access to your credits

### 4. Configure StopSlop

1. Click the StopSlop icon in your Chrome toolbar
2. Paste your API key and click **Save**
3. Set your desired sensitivity level
4. Open or reload LinkedIn

> **Note:** If the popup doesn't save your key properly, you can set it directly in the service worker console. Go to `chrome://extensions/`, find StopSlop, click "Service Worker", and run:
> ```javascript
> chrome.storage.local.set({apiKey: "sk-ant-api03-YOUR-KEY-HERE"}, () => console.log("Done"));
> ```

---

## Cost

StopSlop uses **Claude Haiku 4.5**, which is very inexpensive:

- ~$0.0001-0.0002 per post analyzed
- A typical scrolling session (50-100 posts): **~$0.01-0.02**
- $5 in credits will last months of daily use

Posts are truncated to 1,500 characters to minimize token usage.

---

## File structure

```
stopslop/
├── manifest.json      # Chrome extension manifest (MV3)
├── background.js      # Service worker — API calls, rate limiting, queue
├── content.js         # Injected into LinkedIn — DOM scanning, styling
├── content.css        # Badge, highlight, and hiding styles
├── popup.html         # Extension popup markup
├── popup.js           # Popup logic — settings, stats
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

---

## Troubleshooting

### "NO_API_KEY" errors
Your API key isn't saved. Re-enter it in the popup or force it via the service worker console.

### "credit balance too low"
Your Anthropic account needs credits. Go to [console.anthropic.com/settings/billing](https://console.anthropic.com/settings/billing). Make sure the credits are accessible from the workspace your API key belongs to.

### "Extension context invalidated"
The page is running an old version of the content script. Just reload the LinkedIn tab (F5).

### Posts aren't being scanned
- Check that sensitivity is set to 1 or higher
- Reload LinkedIn after installing/updating the extension
- Open the browser console (F12) on LinkedIn and look for `[StopSlop]` messages

### Badge overlaps LinkedIn UI
The badge is positioned at `right: 85px` to avoid LinkedIn's ⋯ and ✕ buttons. If your layout is different, adjust the `right` value in `content.css`.

---

## Limitations

- **LinkedIn DOM changes:** LinkedIn uses obfuscated CSS classes that change periodically. The extension uses `div[role="listitem"]` which is more stable, but may need adjustment over time.
- **Analysis delay:** Each post requires an API round-trip, so there's a brief delay before scores appear (visible as a subtle scanning animation).
- **Short posts:** Posts under 30 characters are skipped — not enough text to analyze meaningfully.
- **False positives/negatives:** AI detection is probabilistic. Some human posts that happen to be well-structured will score higher; some AI posts with injected personality will score lower.
- **LinkedIn only:** Currently limited to `linkedin.com`. The architecture supports other platforms — it just needs new DOM selectors.

---

## Future ideas

- [ ] Support for other platforms (X/Twitter, Facebook, Reddit)
- [ ] Local ML model option to avoid API costs
- [ ] Per-session cost tracking in the popup
- [ ] Whitelist specific authors
- [ ] Export flagged post statistics
- [ ] Cache scores to avoid re-analyzing posts on page reload

---

## License

MIT

---

## Contributing

PRs welcome. If LinkedIn changes their DOM structure and breaks the selectors, the fix is usually in the `getFeedItems()` and `isPromotedPost()` functions in `content.js`.
