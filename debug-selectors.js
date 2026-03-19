// Paste this in the LinkedIn console (F12) to inspect feed structure
// It will log the class names and structure of feed items

console.log("=== StopSlop DOM Inspector ===");

// Try various known LinkedIn feed selectors
const selectors = [
  ".feed-shared-update-v2",
  ".occludable-update",
  "[data-id]",
  ".scaffold-finite-scroll__content > div",
  ".feed-shared-update-v2__content",
  "main div[data-urn]",
  ".artdeco-card",
  "div.relative.ember-view",
];

selectors.forEach(sel => {
  const els = document.querySelectorAll(sel);
  if (els.length > 0) {
    console.log(`✅ "${sel}" → ${els.length} elements`);
    // Show first element's classes and a text preview
    const first = els[0];
    console.log("   classes:", first.className);
    console.log("   tag:", first.tagName);
    console.log("   text preview:", (first.innerText || "").slice(0, 100));
    console.log("   parent classes:", first.parentElement?.className);
  } else {
    console.log(`❌ "${sel}" → 0 elements`);
  }
});

// Also look for promoted posts
console.log("\n=== Promoted/Ad detection ===");
const allText = document.querySelectorAll("span, a");
let promoCount = 0;
allText.forEach(el => {
  const t = el.textContent.trim();
  if (/^(Promoted|Sponsorisé|Sponsored)$/i.test(t)) {
    promoCount++;
    console.log("🎯 Promo label found:", t, "→", el.tagName, el.className);
    // Walk up to find the feed item container
    let parent = el;
    for (let i = 0; i < 15; i++) {
      parent = parent.parentElement;
      if (!parent) break;
      if (parent.className && (
        parent.className.includes("feed") ||
        parent.className.includes("occludable") ||
        parent.className.includes("artdeco") ||
        parent.dataset.urn ||
        parent.dataset.id
      )) {
        console.log("   → Container found at depth", i, ":", parent.tagName, parent.className.slice(0, 80));
        break;
      }
    }
  }
});
if (promoCount === 0) console.log("No promo labels found in current view");

// Find the main feed container
console.log("\n=== Feed container ===");
const mainFeed = document.querySelector("main");
if (mainFeed) {
  const directChildren = mainFeed.querySelectorAll(":scope > div > div > div");
  console.log("main > div > div > div:", directChildren.length, "elements");
  if (directChildren.length > 0) {
    console.log("First child classes:", directChildren[0].className);
    console.log("First child dataset:", JSON.stringify(directChildren[0].dataset));
  }
}
