// Must stay first: this restores `crypto.randomUUID` before any engine that
// generates an id at import time runs, so an insecure origin (plain HTTP on a
// LAN address) renders the app instead of a white screen.
import "./core/env/cryptoRandomUUID";
import { BASE_URL, IS_PROD } from "./core/env/buildEnv";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./App.css";
import "./index.css";
import "./app/scene/genesis/performance.css";
import Sentinel from "./core/sentinel/Sentinel";
import { initUiEventLog } from "./core/UiEventLog";
import { startCrashSense } from "./core/sentinel/crashSenseBrowser";
import GenesisErrorBoundary from "./app/scene/genesis/GenesisErrorBoundary";

// Real runtime error observation — Sentinel already existed as the
// system's error/event log (feeding CapabilityManifest and, from here
// on, CognitiveContext), but nothing fed it actual uncaught errors or
// rejected promises. Without this, "runtime errors" in the self-model
// meant only errors individual subsystems chose to report — a JS
// exception the app didn't specifically catch was invisible to
// cognition even though it was visible in the browser console.
window.addEventListener("error", (event) => {
  Sentinel.getInstance().error(
    "runtime_error",
    event.message || "Uncaught error",
    event.filename ? `${event.filename}:${event.lineno}:${event.colno}` : "window.onerror",
    { stack: event.error instanceof Error ? event.error.stack : undefined },
  );
});
window.addEventListener("unhandledrejection", (event) => {
  const reason = event.reason;
  Sentinel.getInstance().error(
    "runtime_error",
    reason instanceof Error ? reason.message : String(reason),
    "unhandledrejection",
    { stack: reason instanceof Error ? reason.stack : undefined },
  );
});

initUiEventLog();
// Feels a crash coming (memory, slow frames, a frozen screen, failing calls) and makes room before it happens.
startCrashSense();

const root = ReactDOM.createRoot(document.getElementById("root")!);
root.render(
  <React.StrictMode>
    <GenesisErrorBoundary>
      <App />
    </GenesisErrorBoundary>
  </React.StrictMode>,
);
// Let the boot screen's inline watcher clear its timer and remove itself.
try {
  (window as unknown as { __leluMarkBooted?: () => void }).__leluMarkBooted?.();
} catch {
  /* boot watcher absent */
}

// PWA: register the service worker (app shell + Web Push) in production builds.
// Base-aware so it also works when the app is served under a GitHub Pages
// project subpath, not only at the site root.
if (IS_PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const base = BASE_URL;
    navigator.serviceWorker.register(`${base}sw.js`).catch(() => {
      /* offline shell unavailable — app still runs fully online */
    });
  });
}