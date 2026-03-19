# 🛑 StopSlop

**Block AI-generated slop from your LinkedIn feed.**

StopSlop is a Chrome extension that uses Claude's API to detect and filter AI-generated LinkedIn posts. Think uBlock Origin, but for AI content.

## Features

- **AI Detection** — Each post in your feed is analyzed by Claude Sonnet to estimate the probability it was AI-generated
- **4-level sensitivity slider:**
  - **Off** — No AI detection (ads are still removed)
  - **Flag** — Posts highlighted in red by AI score (light → vivid)
  - **Filter** — Posts >50% AI suspicion hidden, <50% highlighted
  - **Strict** — All posts >25% AI suspicion hidden
- **Always-on ad removal** — Promoted/sponsored posts are removed regardless of sensitivity setting
- **Score badges** — Hover to see detected AI signals

## Installation

1. Clone or download this folder
2. Open Chrome → `chrome://extensions/`
3. Enable **Developer mode** (toggle in top-right)
4. Click **Load unpacked** and select the `stopslop` folder
5. Click the StopSlop icon in your toolbar
6. Paste your Anthropic API key and hit **Save**
7. Navigate to LinkedIn and adjust sensitivity

## API Key

StopSlop uses your personal Anthropic API key (the same one you use with Claude CLI). The key is stored locally in Chrome's sync storage and is only sent to `api.anthropic.com`.

Each post analysis uses ~300-500 tokens on Claude Sonnet, so typical feed scrolling costs a few cents per session.

## How Detection Works

Posts are analyzed for common AI-writing signals:
- Generic motivational framing
- Structured emoji patterns (🚀💡✅)
- Broetry (one sentence per line, dramatic pacing)
- Buzzword-heavy corporate language
- Listicle-style numbered takeaways
- Humblebrags wrapped in pseudo-vulnerability
- Lack of genuine personal specificity

Human-writing signals are also considered:
- Real typos and informal grammar
- Specific anecdotes with real names/dates/places
- Unpolished opinions or controversial takes
- Natural conversational tone

## File Structure

```
stopslop/
├── manifest.json      # Chrome extension manifest (MV3)
├── background.js      # Service worker — handles Claude API calls
├── content.js         # Injected into LinkedIn — scans & styles posts
├── content.css        # Styles for badges, highlights, hiding
├── popup.html         # Extension popup UI
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md
```

## Limitations

- LinkedIn's DOM structure changes periodically — selectors may need updating
- Each post requires an API call, so there's a small delay before scores appear
- Very short posts (<30 chars) are skipped
- Detection is probabilistic — false positives/negatives will occur

## License

MIT
