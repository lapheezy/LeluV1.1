# Browser Independence — what was proven, and what it does not mean

The H1.1 claim was narrow and testable: two Browser windows should not be one Browser wearing two
hats. Before H1.1 the module id was a single `browser`, so two panes rendered the same session and
wrote to the same `lelu.browser.tabs.v1` key. H1.1 introduced `browser:<instanceId>` behind the
existing prefix routing. H1.2's job was to stop taking that on trust.

## Method

A workspace was seeded on a cold page with two Browser instances and different URLs, the app was
allowed to boot, and the live DOM was read:

```
[data-lelu-module-window="browser"]         data-lelu-module-presentation="inline"
[data-lelu-module-window="browser:second"]  data-lelu-module-presentation="inline"
```

Both nodes existed at the same moment. Then the storage each instance had written was read in the
same page:

| Instance | Module id | Storage key | Tab set |
|---|---|---|---|
| primary | `browser` | `lelu.browser.tabs.v1` | `https://en.wikipedia.org/wiki/Bioluminescence` |
| second | `browser:second` | `lelu.browser.tabs.second` | `https://arxiv.org/abs/2401.00001` |

Two distinct keys, two distinct tab sets, one page. The instances are not sharing a session.

## What "independent" means here

**State independence: proven.** Each instance has its own module identity, its own tab list, its own
current URL, its own history array and index, and its own scroll offset in the persisted schema. One
instance navigating does not move the other. Closing one does not close the other.

**Context independence: not true, and never claimed.** Both windows are React components in one
document. They share:

- one origin,
- one `localStorage` (that is *why* the per-instance keys matter — the keys are the separation, not
  the browser),
- one cookie jar,
- one JS realm, one event loop, one `window` object,
- one set of permissions and one cache.

So a page loaded in `browser:second` can read cookies that `browser` also sees, and code running in
either one runs in the same realm. Anyone who reads "independent Browser state" as "sandboxed
browser" is reading it wrong; this document exists so that reading is not available.

## Why that distinction matters for the mission

The H1.1 defect was *duplicated state*, not *missing isolation*. A person who opens two Browsers
expects two places in the world, and getting one place twice is a bug. That is fixed. A person who
expects the two panes to be sandboxed from each other is expecting something this design never
offered, and building that would mean separate origins or separate browser processes — a different
mission with a much larger cost, and one that must not be smuggled in under a continuity label.

## Not verified

- **Cross-origin rendering.** External sites (Wikipedia, arXiv, NASA, OpenStreetMap) refuse to be
  framed, by their own `X-Frame-Options`/CSP. What renders in their place, and whether the Neko
  virtual-browser fallback works, was not exercised. The stored URL is real; the pixel is not proven.
- **Live navigation.** No URL was typed into a Browser window in this run. The two-URL state came
  from a cold-start restore, which is the harder case; a live navigation writing back to its own key
  is covered by unit tests only.
- **Scroll restoration into the live surface.** `scrollY` round-trips as data. Nothing scrolled.

## Reproduction

1. Open the app on a cold page with a seeded snapshot containing two module ids `browser` and
   `browser:second` and two `browsers[]` entries with different URLs.
2. After boot, count `[data-lelu-module-window]` — expect two nodes with those ids.
3. In the console, list `Object.keys(localStorage).filter(k => k.startsWith("lelu.browser"))` — expect
   two keys, and different `tabs[].url` in each.

If only one window appears, or both keys hold the same URL, the independence has regressed.
