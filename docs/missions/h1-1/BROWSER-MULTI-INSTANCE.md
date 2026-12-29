# H1.1 — BROWSER MULTI-INSTANCE

**Principle:** *One authority before parallel systems.*

**Implementation:** `src/core/workspace/BrowserInstances.ts`,
`src/app/scene/genesis/GenesisInterface.tsx` (routing),
`src/app/scene/genesis/GenesisBrowserPanel.tsx` (per-instance storage + new-window control)
**Tests:** `tests/h1-1-browser-instances.test.ts` (17 tests)

---

## 1. The limitation, precisely

The WP21.5 audit's finding was exact: routing is `modules[id]`, and `browser` is one id.

```ts
// GenesisInterface.tsx, before
const MODULE_RENDERERS: ModuleRenderers = {
  ...
  browser: ({ onClose }) => <GenesisBrowserPanel onClose={onClose} />,
```

and the panel persisted to **one global key**:

```ts
const TABS_KEY = "lelu.browser.tabs.v1";   // shared by every Browser window
```

So two Browser panes were the **same session**: same url, same history, same index, same stored tab
set. That is a shared mutable state, not two browsers.

---

## 2. The fix: extend the routing pattern the app already uses

The app already addresses per-entity windows by prefix — `chat:<conversationId>`,
`artifact:<id>`, `atelier:<projectId>`. H1.1 adds the same shape for Browser sessions:

```
browser                 the default session — id unchanged, so nothing that opens it moves
browser:<instanceId>    an additional, independent session
```

```ts
browserWindowId(instanceId)   // "primary" -> "browser";  "abc" -> "browser:abc"
browserInstanceIdOf(moduleId) // "browser" -> "primary";  "browser:abc" -> "abc";  "memory" -> null
isBrowserModuleId(moduleId)
browserStorageKey(instanceId) // "primary" -> "lelu.browser.tabs.v1"
                              // "abc"     -> "lelu.browser.tabs.v1.abc"
```

Three properties follow directly:

* **Existing behaviour is byte-identical.** `modules["browser"]` still renders the same component, and
  `browserStorageKey("primary")` returns the historical key, so a person's existing saved tabs are
  not lost when this ships.
* **`browser:` with an empty value is rejected** (`browserInstanceIdOf("browser:") === null`), because
  an empty instance id cannot identify a session.
* **Non-browser modules cannot be mistaken for sessions** — `browserInstanceIdOf("chat:conversation-a")`
  and `browserInstanceIdOf("memory")` both return `null`.

### Routing (additive, one branch in `resolveModule`)

```ts
const browserInstanceId = browserInstanceIdOf(id);
if (browserInstanceId) {
  return ({ onClose }) => (
    <Suspense fallback={null}>
      <GenesisBrowserPanel instanceId={browserInstanceId} onClose={onClose} />
    </Suspense>
  );
}
```

This uses the **same** window frame, the same `GenesisModuleHost`, the same title bar and the same
`openModule`/`closeModule` lifecycle. It adds sessions, not a second window system.

---

## 3. Independence, field by field

| Requirement | How it is met | Test |
|---|---|---|
| Independent URLs | each instance's `url` lives in its own `BrowserSessionState` | `two instances keep independent urls and histories` |
| Independent navigation state | `navigate/back/forward` operate on one instance's history only | `back and forward are per instance and bounded` |
| Independent histories | history arrays are replaced, never mutated in place | `navigating an instance pushes only its own history` |
| Independent scroll | `setScroll(instanceId, y)`; a new page resets only that instance | `scroll position is independent per instance` |
| Independent session identifiers | `create()` mints `browser:<creationBasis>` | `created instances have distinct ids` |
| Independent persisted tab sets | `browserStorageKey(instanceId)` is per instance | `every other instance gets its own storage key` |
| Proper window restoration | sessions project into and rehydrate from the workspace snapshot | `sessions survive a snapshot round trip, independently` |
| Correct cleanup when closed | `close(id)` removes only that instance | `closing one instance leaves every other instance intact` |
| No shared mutable state | `get()` returns a clone; no two instances share a history array | `no two instances share a history array by reference` |

### Anti-aliasing guarantee

`BrowserInstanceRegistry.get()` returns a **clone** (`{ ...session, history: [...session.history] }`),
and `fromSnapshot()` copies each history array. Tests assert that pushing to a returned history does
**not** reach registry state, and that pushing to a projection after a rehydrate does **not** reach the
revived session.

---

## 4. Opening a second, genuinely independent window

A control was added beside the existing "New tab" button in the Browser toolbar:

```tsx
<button aria-label="New Browser window" title="Open another independent Browser window"
  onClick={() => {
    const newInstance = BrowserInstanceRegistry.getInstance().create();
    genesis.openModule(browserWindowId(newInstance));
  }}>⧉</button>
```

It is deliberately **not** a new tab (a tab shares the session) and **not** another pane (a pane shares
the session). It mints a new instance id and opens a new module id.

---

## 5. Where the session state lives, and why that is not two sources of truth

* The **panel** remains the authority for its tab list — that is the pre-existing store
  (`KvStore`), now keyed per instance, and it already survived reloads.
* The **registry** holds identity + current location (url, history, index, scroll), and is the
  projection the workspace snapshot records.

One writer (the panel, via a mirror effect), one consumer (the snapshot). The panel's mirror effect
pushes the active tab into the registry only when the url actually differs, so it is a projection
rather than a competing store.

---

## 6. What is verified and what is not

| Claim | State | Note |
|---|---|---|
| Many independent instances, no shared state | **VERIFIED (unit)** | 17 tests in `tests/h1-1-browser-instances.test.ts` |
| Legacy `browser` id unchanged | **VERIFIED (unit)** | `browserWindowId("primary") === "browser"` |
| Legacy saved tabs preserved | **VERIFIED (unit/code)** | `browserStorageKey("primary") === "lelu.browser.tabs.v1"` |
| Two windows rendering different sites side by side | **NOT VERIFIED (rendered)** | not driven in a browser in this environment |
| Cross-origin iframe scroll restoration | **NOT VERIFIED** | the iframe's internal scroll is not observable from the parent document; `scrollY` round-trips through the registry and snapshot but nothing populates it from a live cross-origin frame |
| Independent browsing histories in a real engine | **PARTIALLY VERIFIED** | per-instance history is modelled, persisted and unit-tested; no second browser engine is available here, so "where supported" remains engine-dependent and unmeasured on device |
