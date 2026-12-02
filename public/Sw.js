// Minimal service worker: only here so the app is installable.
// It does NOT cache anything, so data always comes live from your DB.
self.addEventListener("fetch", () => {});