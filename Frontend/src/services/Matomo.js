// Sends commands to Matomo through the _paq queue.
// Before matomo.js loads, _paq is a plain array that queues commands; after it loads, Matomo
// replaces it with its own object that still has push(). So never check Array.isArray here:
// that check silently dropped every command once Matomo had loaded.
function pushMatomo(...args) {
  if (typeof window === "undefined") return;
  window._paq = window._paq || [];
  window._paq.push(args);
}

const PRIVATE_PREFIXES = [
  "/editorial",
  "/admin",
  "/reader",
  "/preview",
  "/media-picker-test",
  "/cloudfront-test",
];

function isPrivatePath(pathname) {
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

// The previous page, so Matomo sees in-app navigation as page -> page instead of every page
// looking like a fresh direct visit.
let previousUrl = null;

// Set the authenticated user's ID after login. Does NOT count a page view.
export function initMatomo(userId = null) {
  if (userId) {
    pushMatomo("setUserId", String(userId));
  }
}

// Track React route changes (private pages are skipped).
export function trackPageView(title) {
  if (typeof window === "undefined" || isPrivatePath(window.location.pathname)) return;

  const url = window.location.href;
  if (previousUrl) {
    pushMatomo("setReferrerUrl", previousUrl);
  }

  if (title) {
    pushMatomo("setDocumentTitle", title);
  }

  pushMatomo("setCustomUrl", url);
  pushMatomo("trackPageView");
  previousUrl = url;
}

// General event tracking.
export function trackEvent(category, action, name = undefined, value = undefined) {
  pushMatomo("trackEvent", category, action, name, value);
}

// Track magazine interactions.
export function trackMagazineEvent(action, magazineTitle, value) {
  trackEvent("Magazine", action, magazineTitle, value);
}

// Track game interactions.
export function trackGameEvent(action, gameTitle, value) {
  trackEvent("Games", action, gameTitle, value);
}

// Track login and registration.
export function trackUserEvent(action, userId) {
  trackEvent("User", action, userId ? String(userId) : undefined);
}