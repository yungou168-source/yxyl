// Capture the original URL state BEFORE any SDK code runs.
// This module is imported first so it initializes before RouteManager or AppLayout.
// When RouteManager calls history.pushState() to add ?sid=..., we still have
// the original clean URL stored here.
export const originalSearch = window.location.search;
