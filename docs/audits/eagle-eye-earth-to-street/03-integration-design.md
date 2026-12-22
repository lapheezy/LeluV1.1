# Integration design — Eagle Eye Earth-to-street (piece 2, for Heru's design check)

Nothing here is built yet. It says how pieces 3–6 fit into the existing CORE without replacing it. All paths are exact files in this repo.

> **Correction (Heru, 2026-12-22), applies to every mention of a second Earth below:** the Earth and the LÉLU core are ONE object. There is no separate `TestPlanet` globe beside the core any more. The one body (`GenesisCoreBody`, r=0.9) has three looks — CORE, EARTH and MERGED — morphed on the same mesh by `uEarthMix` (see `materials/GenesisCoreMaterial.ts`, `body/bodyState.ts`, `core/world/bodyMode.ts`; proof in `proofs/eagle-eye/README.md`, section "ONE BODY: core / earth / merged"). Eagle Eye markers, planes and ships are children of that body and fade in with the Earth mix; the Earth-to-street ladder below is built on that one body, not on a second globe.

## 0. Decisions the design rests on

- **One engine by default: Three.js (already in CORE).** The Earth is the existing `TestPlanet` globe with its safe placement. No Cesium unless Heru says yes (see §11).
- **Extract, don't adopt:** globescope's schema/status/cache patterns and openhighways' adapter contract are copied (small, licence-clean MIT code, no new service); no Argus code; no openCAM (does not exist).
- **Backend is local to LÉLU:** a Vite plugin (dev) + `server.ts` mount (prod) holding a small camera registry (JSON/SQLite), provider adapters, a liveness sweep and a media proxy. No third-party account needed for the Florida cameras; Mapillary/KartaView are optional street-imagery adapters behind the same interface.
- **No new WebGL context:** camera markers and globe layers are Three.js objects in the existing canvas. The street viewer reuses the same container (a single `<img>`/`<canvas>` overlay that pauses the 3D camera) instead of a second canvas.
- **No kitchen-sink dependencies:** add only `hls.js` (HLS playback where a feed is an authorised HLS stream) and, if needed, `rbush` (MIT, 30 KB, 2D R-tree). No Cesium, no MapLibre, no new map library in the default path.

## 1. Zoom ladder in the existing CORE — one continuous camera

The existing camera model already gives us `altitude` in Earth radii (`earthView.altitude`, currently ~12.7 world, ~4.4–5.9 zoomed) and `zoomT` (0…1). The ladder is a pure function of altitude plus the scene context (which Earth, which centre):

| Level | Name | Altitude (Earth radii) | `zoomT` | What is shown on the globe | Camera |
|---|---|---|---|---|---|
| L0 | World | ≥ 9 | 0.10–0.16 | secondary Earth beside the core, no geographic labels, no camera markers (only optional "N cameras in view" count in the readout) | existing `[0,0,5]` orbit, core primary |
| L1 | Continent | 5–9 | → 0.5 | Natural Earth country/state outlines drawn on the globe surface; coverage density as a low-opacity heat layer from the camera index (hex/geohash cells) | fly to the Earth (existing `flyToEarth`) |
| L2 | Country | 2.5–5 | 0.5–0.75 | country label, state/province borders, state-level coverage clusters | closer to the band-centred globe; same safe placement |
| L3 | State / province | 1.2–2.5 | 0.75–0.9 | state outline, major highways (FDOT/OSM lines), city labels, **city clusters** (count badges) | Earth fills the band; tilt allowed ±35° |
| L4 | City | 0.5–1.2 | 0.9–0.98 | neighbourhood names, main roads, landmark labels, **individual camera markers clustered** | camera target = city; Earth surface visible as a textured disk |
| L5 | Neighbourhood / street | 0.08–0.5 | ≥ 0.98 | street names and intersections (vector tiles), every camera marker with direction cone, street-imagery coverage lines | globe surface becomes a tilted map (pitch 0–60°), still the same 3D scene |
| L6 | Camera | camera frustum fits the marker | — | selection panel; live stream or latest snapshot; nearby cameras | camera parks 40 m above the road looking along `direction`, then the street viewer takes over |

How it stays one camera:

- The scene keeps **one** `PerspectiveCamera` (Three.js). Levels only change its distance, target lat/lon and pitch; there is no scene swap and no iframe. The Earth's texture/LOD material changes per level (see §2), not the camera.
- The camera state gains a geographic centre: `earthView.center = { lat, lon }` besides the existing `camera` vector. Flying to a place = `cosmos-navigate` to `surfacePoint(lat, lon) + up × altitude`, with `lookAt = surfacePoint(lat, lon)`; the existing `flyCameraTo` easing is reused (same 1.5 s flight, same cinematic claim so the ambient waypoint timer does not steal the view).
- The Earth stays a sphere in world units (radius 0.42 at `lifeScale 1.05`). Beyond L4, the "map" is the sphere seen close up: at altitude 0.08–0.5 R the visible cap is small enough that local tile geometry can sit on a tangent plane glued to the sphere surface (`sphere + ε`), avoiding curvature distortion while keeping the globe underneath.
- Mobile pinch/zoom: existing OrbitControls pinch drives `altitude`; a pinch simply changes the level continuously. The safe band (between readout and pill/composer) continues to apply while on the global levels; from L5 the band is replaced by the "no panel over chat" rule (panels dock to the side/top, never over the composer).
- Level changes are *hysteretic* (enter L4 at altitude 1.2, leave at 1.35) to stop LOD flicker.

## 2. Geographic data on the Earth (what draws the map without a paid basemap)

- L1–L2 (world/continent/country): Natural Earth 1:110m/1:50m admin-0 and admin-1 boundaries (public domain) as line geometry on the globe; no raster tiles at these levels (keeps the transforming core look and the triangle budget — lines are a few hundred segments, drawn as `LineSegments`).
- L3–L4: US states/counties from the US Census TIGER cartographic boundary files (public domain) and FDOT road centre-lines for Florida (public record) or OSM extracts (ODbL, attribution "© OpenStreetMap contributors"). Rendered as vector lines, not a texture.
- L5–L6: vector street tiles. Preference order: (1) self-hosted vector tile set built from an OSM Florida extract (`tilemaker`/`planetiler`, output served from `/tiles/`; ODbL attribution), (2) a free-tier tile provider only if Heru accepts its terms. Raster satellite imagery (if requested at L2–L5) needs its own source decision (NASA GIBS/Blue Marble is public domain but coarse; commercial imagery is paid) — design question Q3.
- All overlays are children of the existing Earth group so the safe placement and the zoom flight keep working unchanged. Draw calls stay under the current phone budget: boundaries 1 `LineSegments`, roads ≤ 3, markers 1 `InstancedMesh`, clusters 1 `InstancedMesh` + DOM labels capped at 12.

## 3. Spatial index and clustering

- **Registry → client index:** the camera registry (thousands of rows, ~4,000 for Florida; a few hundred KB compact) is fetched once per session as a compact columnar payload and indexed in a Web Worker; only the visible bbox is ever requested from the server for detail (status, fresh URL, snapshot).
- **Index structure:** a geohash-prefix grid (no dependency): each camera gets geohash prefixes at the precisions used by levels L2–L6 (precision 3 ≈ 156 km, 4 ≈ 39 km, 5 ≈ 5 km, 6 ≈ 1.2 km, 7 ≈ 150 m). Server-side SQLite keeps `lat, lon, geohash5, geohash6, status, provider, kind` plus a btree on `(geohash6, status)`; client worker keeps a sorted array of `geohash5` buckets and uses binary search for bbox → no R-tree dependency needed. If Heru prefers a library, `rbush` (MIT, ~30 KB) is the only addition.
- **Clustering:** at a given zoom (level), markers are aggregated by geohash precision `p(level)`: L1 p=2, L2 p=3, L3 p=4, L4 p=5, L5 p=6, L6 none. Cluster = count + centroid + worst-case status badge ("12 live", "3 offline"). At L0 nothing is drawn. Cluster split threshold is the same as the geohash cell (no fuzzy radii), so markers never jitter on pan and each camera belongs to exactly one cluster per level.
- **Lazy detail:** individual camera objects (3D marker mesh with direction cone, label, snapshot URL) are created only for clusters that resolve to single cameras *and* only for those inside the viewport (plus 20% margin). Everything else is instanced cluster dots.
- **Geographic accuracy:** marker position = `lat/lon → Vector3` on the Earth sphere using the same formula as the existing `earthRoutes.ts` (lat/lon round-trip already tested). Markers are placed at radius × 1.01 so they never z-fight the surface; direction cone uses the FL511 `DIRECTION` (N/S/E/W → bearing) or the camera's `direction` degrees.

## 4. Viewport query flow

```
camera (Three.js) ──▶ visible cap bbox {w,s,e,n} + altitude + level   (every frame, cheap)
        │  debounce 250 ms, skip if bbox unchanged by < 5%
        ▼
Web Worker index (registry snapshot)
        │  clusters for this level (geohash p) + single-camera ids
        ▼
GET /api/earth/cameras?bbox=w,s,e,n&level=L&status=live,stale,offline,unknown&limit=500
        │  (server: SQLite bbox query → rows + cached status; never calls upstream)
        ▼
scene: InstancedMesh clusters / camera markers, DOM labels (≤ 12)
GET /api/earth/cameras/:id/image → media proxy (cached frame, live/stale headers)
GET /api/earth/cameras/:id  → full metadata, nearby (same geohash prefix ring)
```

- The registry endpoint `GET /api/earth/cameras/index` returns the compact index (id, lat, lon, kind, status, provider, cluster key) with `ETag`; client revalidates every 10 min.
- The liveness sweep is server-side only; the client never probes upstream hosts.
- Selection panel opens on marker click or via LÉLU; it fetches `/api/earth/cameras/:id` (metadata + 3 nearest cameras via geohash prefix ring) and shows snapshot/HLS through the proxy.

## 5. Status model (live, stale, offline, unknown) and historical labelling

Server-side sweep (inspired by globescope, numbers chosen for Florida's ~2 min snapshot cadence):

| State | Rule (all from our own probes, never from a provider field) | UI label |
|---|---|---|
| `live` | last probe HTTP 200 + image magic/type OK **and** `now − last_verified ≤ 2 × update_interval` (capped at 10 min) **and** frame hash changed within `max(6 × update_interval, 30 min)` | **LIVE CAMERA** (for snapshots: "LIVE · snapshot updated N s ago") — only when the frame is actually refreshing |
| `stale` | last probe was good but `now − last_verified > 2 × update_interval`, **or** the frame hash is unchanged for > 30 min (globescope uses 90 min; we use 30 for 2-min feeds) | **LATEST SNAPSHOT · hh:mm** (never "live") |
| `offline` | 2 consecutive failed probes (timeout, non-200, not an image, placeholder signature), or a 404/410 | **OFFLINE** (kept on the map dimmed, still selectable, shows last good time if any) |
| `unknown` | never probed yet | **UNKNOWN** (grey ring; no claim) |

- The registry's `provider_state`/`TIMESTAMP` are stored as metadata only and never drive status: the public ArcGIS FL511 mirror reports `TIMESTAMP` values from 2020–2026-07 while the snapshot host is live today (see `04-feed-check.md`).
- Placeholder detection: same source + identical/near-identical frame hash served for many cameras = agency "camera unavailable" card → `offline` with `provider_state: placeholder` (idea from globescope `placeholder_sigs`).
- **Historical is a separate axis, not a status:** street imagery (KartaView/Mapillary) and any archived frame always carry `imageryKind = historical | satellite | live-snapshot | live-stream`, a capture date, and the label **HISTORICAL STREET IMAGERY · captured YYYY-MM-DD** (or SATELLITE). The renderer never promotes a historical item into the live status list; the camera panel shows two separate rows: "Camera status" and "Imagery type".
- A "Live" badge requires `status === live && imageryKind === live-stream` (or `live-snapshot` with a fresh hash); everything else shows its timestamp.

## 6. Street-level viewer and transitions

- Three visual modes inside the same Earth container:
  1. **Globe / surface mode** (L0–L5): the existing 3D scene.
  2. **Camera mode** (L6): the camera flies to 40 m above the marker along its direction; a camera panel appears (snapshot `<img>` auto-refreshing per `update_interval`, or `hls.js` player when `stream_url` is an authorised HLS playlist, with snapshot as fallback and on error).
  3. **Street mode**: when no camera exists at a selected point, or the user asks for street-level, the panel opens a street viewer: a flat/panorama image layer positioned over the Earth container area (single `<img>` with CSS pan, or a `THREE.SphereGeometry` panorama in the existing canvas for 360 sources) + prev/next along the sequence, a mini-map dot, capture date, credit line, and "Back to Earth".
- Transitions: globe → camera = existing `flyCameraTo` (1.5 s ease) to the marker position; globe → street = 1.0 s fly to the nearest street photo's position then cross-fade (200 ms) to the photo layer; leaving street mode cross-fades back. The 3D camera pauses while in street mode (no wasted frames) and resumes where it was.
- Button "Move to next camera" cycles the 3 nearest cameras by bearing from the current centre; "previous" reverses.
- When there is no camera **and** no street imagery for the point, the panel says exactly: "No public camera or street imagery available here." (mission rule: coverage unavailable, never faked).

## 7. Free street imagery and 360 sources

| Source | Type | Access | Licence / credit | Use |
|---|---|---|---|---|
| KartaView (OpenStreetCam) | flat street photos + sequences, historical | public API, no token required for reads (100 req/h) | CC BY-SA 4.0, credit "© Grab and KartaView Contributors" | first street source; adapter `kartaview.ts`; fetch on demand only, never mirror |
| Mapillary | flat + **360 panoramas**, sequences, coverage, capture date | free client token (Graph API v4); thumbnail URLs expire → resolve per view | CC BY-SA 4.0, credit "© Mapillary contributors" + link; commercial use has extra terms | second source and 360 panoramas; adapter `mapillary.ts`; viewer: own sphere panorama or MIT `mapillary-js` |
| Florida DOT / FL511 snapshots | live road camera stills | no key (image host public, verified) | FDOT/FL511 public feed, attribution "Florida DOT / FL511"; not recorded or stored longer than the frame cache | primary camera source for Tampa (see §9) |

No Google Street View (proprietary, no display licence); no paid street-imagery API.

## 8. LÉLU's natural-language control of the renderer

How it works: tools run on the client (`ToolRegistry` → `ToolDispatcher`); scene tools dispatch window events that the `Earth` layer listens to (same pattern as today's `cosmos-navigate` / `eagle-eye-fly-earth`), and read state from `earthSceneState` (a small store beside `earthView.ts`). So LÉLU drives the same renderer the user sees, through registered tools with schemas — no vision calls, no paid API.

### Tools that exist today (registered in `src/core/earth/EarthTools.ts` via `registerEarthTools()`, category Earth / Deflock)

| Tool id | Exists | Today it drives | Gap for the mission |
|---|---|---|---|
| `earth.show`, `earth.search_place`, `earth.geocode`, `earth.reverse_geocode`, `earth.navigate`, `earth.query_nearby`, `earth.query_radius`, `earth.query_entities`, `earth.set_layer`, `earth.track`, `earth.inspect`, `earth.context` | yes | the separate `EarthCore` singleton/surface (`EarthCore.ts`, `GenesisEarthCore.tsx`, `GenesisEarthMap.tsx`) | not wired to the `/` CORE scene; `executeEarthTool` has no call site in `src/`; no zoom ladder, no cameras |
| `deflock.cameras`, `deflock.analyze`, `deflock.route` | yes | ALPR camera points (OSM/DeFlock) — different data from public traffic cameras | keep as is; do not merge with traffic cameras |

### Tools to add (new category `Earth Cameras`, new file `src/core/earth/EarthCameraTools.ts`, registered beside `registerEarthTools()` in `Bootstrap.ts`)

| Tool id | Purpose | Input | Maps to |
|---|---|---|---|
| `earth.zoom_to` | "Take me to Tampa." / "Show me Florida." / "Zoom into Dale Mabry Highway." | `{ place?: string, lat?: number, lon?: number, level?: "continent"\|"country"\|"state"\|"city"\|"neighbourhood"\|"street"\|"camera", road?: string }` | geocode (Nominatim/Photon, cached) → `earth-scene-navigate` event → camera flight + `earthView.center` + level |
| `earth.view_global` | "Return to the global Earth view." | `{}` | existing `flyToCore` path (`cosmos-navigate` to `[0,0,5]`, cinematic claim) |
| `earth.cameras_nearby` | "Show available cameras around this intersection." | `{ lat?, lon?, radiusKm?, limit?, status? }` | registry bbox query (client worker), returns ids + count per status; renderer shows markers |
| `earth.camera_open` | "Open the nearest operational highway camera." | `{ id?: string, nearest?: boolean, status?: "live" }` | select marker → fly to camera → camera panel (`earth-scene-open-camera`) |
| `earth.camera_next` | "Move to the next camera." | `{ direction?: "next"\|"prev" }` | cycle 3 nearest cameras |
| `earth.street_view` | "Show me street-level imagery here." | `{ lat?, lon?, source?: "kartaview"\|"mapillary" }` | street adapter → street viewer; or "coverage unavailable" |
| `earth.scene_state` | Context for LÉLU's reasoning | `{}` | returns `{ center, altitude, zoomT, level, selectedEntity, visibleMarkers, cameraStatus, imageryKind, selectedCamera, attribution }` |

Existing `earth.navigate` gains a `target: "scene" | "core"` argument (default `"scene"` for the `/` page) so the model does not need to learn new words for simple navigation. Registering these tools adds lines to the Earth category in the tool catalogue; tests in `tests/self-awareness.test.ts` / `tests/eagle-eye-architecture.test.ts` must still pass (they check tool/architecture invariants).

Command → tool examples from the spec: "Take me to Tampa." → `earth.zoom_to{place:"Tampa, FL"}`; "Show me Florida." → `earth.zoom_to{place:"Florida", level:"state"}`; "Zoom into Dale Mabry Highway." → `earth.zoom_to{road:"Dale Mabry Highway", place:"Tampa, FL", level:"street"}`; "Show available cameras around this intersection." → `earth.cameras_nearby`; "Open the nearest operational highway camera." → `earth.camera_open{nearest:true,status:"live"}`; "Show me street-level imagery here." → `earth.street_view`; "Move to the next camera." → `earth.camera_next`; "Return to the global Earth view." → `earth.view_global`.

## 9. Florida feeds — legal and real for Tampa, I-275, I-4, I-75, Dale Mabry

| Feed | Endpoint | Status / evidence | Legal / terms | Role |
|---|---|---|---|---|
| FL511 official list | `https://fl511.com/List/GetData/Cameras` (DataTables JSON), `https://fl511.com/cctv`, `/map` | **blocked from this VM**: CloudFront HTTP 403 on every path (bot/WAF) — unproven here, expected reachable from the visitor's browser/served page; do not bypass | FL511 site states "Video and images are neither stored nor recorded." Public feed for public viewing; attribute "Florida DOT / FL511"; display only, no recording/archiving | primary registry when reachable; scheduled server fetch with fallback below |
| FL511 public GIS mirror (ArcGIS Online, owner `jray5500`, item `8c0046dd833347bea1c39decec1d3abb`) | `https://services.arcgis.com/3wFbqsFPLeKqOlIK/arcgis/rest/services/FL511_Traffic_Cameras/FeatureServer/0/query` | **verified HTTP 200**: 4,057 cameras; Hillsborough 261; I-4 211 (statewide); I-75 578 (statewide); "Dale Mabry" 8; real lat/lon; `IMAGE` = `https://images-dis.divas.cloud/DGI/chan-<n>_h.jpg`; `TIMESTAMP` stale (Jul 2026 and older) | Unofficial third-party mirror ("Traffic Cameras from FL 511", no licence/ToS stated, last modified 2022-03-08) — use **only as a bootstrap list** of ids/positions/names; status/last-verified always from our probes; re-verify each row against the image host | fallback registry import for Tampa today |
| FDOT DIVAS snapshot host | `https://images-dis.divas.cloud/DGI/chan-<n>_h.jpg` | **verified live HTTP 200** `image/jpeg` 720×480 for 5 of 6 tested channels (I-275 SB at I-4, I-4 W of Branch Forbes Rd, I-75 SB north of Big Bend Rd, I-275 at Dale Mabry SB, I-275 SB ramp from SR-60, I-275 at Fletcher Ave); `Last-Modified` 21:11–21:13 GMT today; one mirror row (chan-10182, "Dale Mabry at Hillsborough Ave") returned **404** | FDOT's DIVAS image service, public; on-demand display, short cache only (no archive) | the live snapshot URL for every FL511 camera |
| HLS video URLs (`videoUrl` in FL511 rows) | provider HLS playlist (often `dis-*.divas.cloud/chan-*_h/index.m3u8`) | not reachable from here while fl511.com is 403; third-party code notes Florida HLS "require authorization" in some clients | play only when the provider publishes it publicly; otherwise snapshot-only. No token/URL forging | live stream when proven playable, snapshot otherwise |

Tampa coverage (from the verified mirror): Hillsborough 261 cameras; I-275 corridor: e.g. `2544` I-275 N of Sligh Ave (28.01261, −82.45492), `2851` I-275 at Fowler Ave (28.05426, −82.45511), `3276` I-275 SB at I-4 (27.96464, −82.45341), `828/829` I-275 at Dale Mabry (27.9551, −82.5059 / −82.5051), `2938` I-275 at Fletcher Ave (28.06788, −82.45447); I-4: `3172` I-4 W of Branch Forbes Rd (28.027105, −82.203505), `3174` WBM at Selmon Connector (27.965337, −82.426947); I-75: `1114` SB north of Big Bend Rd (27.805517, −82.35293); Dale Mabry: `1043` Dale Mabry at Hillsborough Ave (27.995833, −82.505), `1267` Gandy at Dale Mabry Hwy (27.893438, −82.506656), `832` I-275 NB N of Dale Mabry/Himes (27.955426, −82.496061), `836` Dale Mabry at Cherry St (27.962414, −82.505671), `837` Dale Mabry at Tampa Bay Blvd (27.972572, −82.5057), `841` Dale Mabry at Lemon St (27.949885, −82.505393).

## 10. Caching, rate limits, concurrency, failure recovery

| Data | Where | TTL / policy |
|---|---|---|
| Camera index (id, lat, lon, kind, status, provider) | server ETag + client memory/IndexedDB | revalidate every 10 min; full re-ingest of the provider list every 6 h |
| Provider list (FL511 mirror / official) | server SQLite | 6 h; mirror row re-verified lazily; retired cameras kept 7 days as `offline` then dropped |
| Liveness probe per camera | server | every `update_interval` (observed 120 s for DIVAS; default 120 s, clamp 60–300 s), per-host concurrency 2, global 8, timeout 12 s; backoff 2× on failures; after 2 failures → `offline`, probe slows to 15 min |
| Snapshot frame (`/api/earth/cameras/:id/image`) | server memory cache (bounded, e.g. 48 MB) | `max-age = clamp(update_interval, 8, 300)` s; `stale-while-revalidate=60`, `stale-if-error=300`; error cache 30 s; never stores beyond cache (no archive) |
| HLS segments | server proxy | segment `max-age=10`, playlists `no-store` (same as globescope) |
| Camera detail + nearby | client React Query | `staleTime` 60 s |
| Reverse geocode (camera → city/street) | server SQLite | permanent per rounded coordinate (4 decimals) |
| Geocode for "Take me to X" | server + client | 7 days |
| Street imagery metadata (KartaView/Mapillary sequences in bbox) | client cache keyed by rounded bbox + level | 24 h for coverage; Mapillary image URLs resolved fresh (they expire) |
| Vector tiles / boundaries | browser HTTP cache | tiles 24 h, Natural Earth/TIGER geometry shipped once with the app (a few hundred KB) |
| Client viewport requests | debounce | 250 ms, cancel in-flight on change, max 2 in flight |

Failure recovery: if the upstream list fails, the last good registry stays; if the image host fails for one camera, its last cached frame is served with `stale` semantics (or an explicit "snapshot unavailable" state); if fl511.com is blocked from the server, the mirror import + DIVAS probes remain; a host that returns 429/5xx raises the per-host delay; all upstream URLs come from the registry rows only (the proxy never accepts a caller-supplied URL).

## 11. Cesium — yes/no trade-off (Heru's decision)

| | CesiumJS as the Earth surface (ADOPT) | Three.js only (default in this design) |
|---|---|---|
| Licence | Apache-2.0 engine | existing code |
| Imagery/terrain | Ready-made ion layers (token + quota/paid tiers) or self-hosted tiles; terrain and 3D buildings come free-ish | self-hosted Natural Earth/TIGER/OSM vectors; no global satellite imagery unless a source is chosen |
| Integration | Second WebGL engine: either a second canvas beside the CORE (visually a separate world unless carefully synced) or replacing the Earth globe inside the CORE canvas with a Cesium widget — the core stays Three.js; two cameras/controls to synchronise; bundle grows by megabytes; phone budget at risk | one engine, one camera, one canvas, existing safe placement/zoom flight/tests keep working |
| Strength | true globe-scale 3D Tiles, terrain, huge vector/3D data, standard camera math | fits the "CORE is the hero" design and the 20k-triangle phone budget |
| Recommendation | not needed for the stated acceptance (camera markers, street imagery, LÉLU control at region scale) | **use Three.js; revisit Cesium only if global terrain/satellite/3D buildings become required** |

## 12. Exact files to add or change (pieces 3–6)

### New — core services (pure, testable, no scene imports)

- `src/core/earth/cameras/types.ts` — `CameraRecord` (unified schema, every field incl. `attribution`, `license`, `accessRestrictions`), `CameraStatus`, `ImageryKind`, `CameraCluster`.
- `src/core/earth/cameras/schema.ts` — validation + normalisation of provider rows to `CameraRecord`; `id = <provider>:<nativeId>`.
- `src/core/earth/cameras/spatial.ts` — geohash encode/prefix helpers, bbox → geohash cells, cluster key per level, `clampDisc…`-style pure maths.
- `src/core/earth/cameras/status.ts` — the status state machine (live/stale/offline/unknown/placeholder), freshness thresholds, label strings ("LIVE CAMERA", "LATEST SNAPSHOT", "HISTORICAL STREET IMAGERY").
- `src/core/earth/cameras/providers/fl511.ts` — FL511 official DataTables fetch + ArcGIS mirror bootstrap adapter (list only), DIVAS snapshot URL rule.
- `src/core/earth/cameras/providers/kartaview.ts`, `providers/mapillary.ts` — street-imagery adapters (on-demand only; credit strings in code).
- `src/core/earth/cameras/nearby.ts` — nearest cameras by geohash ring + bearing, "next camera" order.
- `src/core/earth/cameras/geocode.ts` — Nominatim/Photon lookup with cache and user-agent (no key).
- `src/core/earth/EarthCameraTools.ts` — the seven new tools (§8) + `registerEarthCameraTools()`.
- `tests/eagle-eye-cameras.test.ts` — status rules, clustering determinism, bbox query, "historical never live", schema normalisation.

### New — backend (local middleware)

- `plugins/earthCamerasApi.ts` — Vite dev middleware + production handler (same contract as `plugins/aisBridgePlugin.ts`): `/api/earth/cameras/index`, `/api/earth/cameras?bbox=…`, `/api/earth/cameras/:id`, `/api/earth/cameras/:id/image` (proxy + cache), `/api/earth/street/search`, `/api/earth/geocode`.
- `plugins/earthCameras/registry.ts` — in-memory/SQLite registry store (camera rows, probes), ingest + liveness sweep loops, media cache, per-host limiter.
- `server.ts` — mount `earthCamerasApi` alongside the AIS bridge and other middlewares; log state on boot.
- `.env.example` / project secrets doc — optional `MAPILLARY_TOKEN`, `EARTH_CAMERAS_LIVE_SWEEP` (off in dev), `FL511_SOURCE=auto|mirror|official`.

### New — scene (Eagle Eye Earth layer)

- `src/app/scene/genesis/eagleEye/earth/geoMath.ts` — lat/lon ↔ world on the Earth sphere, bbox of the visible cap, level from altitude (pure, tested).
- `src/app/scene/genesis/eagleEye/earth/GeoLines3D.tsx` — country/state boundaries, Florida roads, street vectors (L1–L5).
- `src/app/scene/genesis/eagleEye/earth/CameraMarkers3D.tsx` — instanced clusters + single-camera markers with direction cones; click → select.
- `src/app/scene/genesis/eagleEye/earth/useViewportCameras.ts` — worker index + debounced `/api/earth/cameras` bbox query.
- `src/app/scene/genesis/eagleEye/earth/cameraIndex.worker.ts` — registry index + geohash clustering off the main thread.
- `src/app/scene/genesis/eagleEye/earth/CameraPanel.tsx` — selection panel (snapshot/HLS, status badge, source, capture time, attribution, nearby, next/prev), docks clear of the composer; replaces nothing in the existing Eagle Eye panel (opened from the Eagle Eye overlay).
- `src/app/scene/genesis/eagleEye/earth/StreetViewer.tsx` — street photo/360 viewer layer + transitions.
- `src/app/scene/genesis/eagleEye/earth/sceneBridge.ts` — `earth-scene-*` events and `earthSceneState` store, read by `EarthCameraTools`.

### Changed — existing files (small, surgical)

- `src/app/scene/genesis/eagleEye/earthPlacement.ts` — level/altitude helpers next to `earthSafeRect` (no change to current rules for L0–L1).
- `src/app/scene/genesis/eagleEye/EagleEyeEarth3D.tsx` — mount the `earth/` layer inside the rotating Earth group; publish `center.lat/lon`, `level`, `clusterCount`, `selectedCameraId` into `earthView.ts`.
- `src/app/scene/genesis/eagleEye/earthView.ts` — add `level`, `center`, `cameraCounts {live,stale,offline,unknown}`, `selectedCameraId`, `imageryKind`.
- `src/app/scene/genesis/eagleEye/EagleEyeOverlay.tsx` — readout shows level name + camera counts; camera caption shows the active imagery label ("LIVE CAMERA" / "LATEST SNAPSHOT" / "HISTORICAL STREET IMAGERY"); host `CameraPanel`/`StreetViewer`.
- `src/app/scene/genesis/render/DebugPlanet.tsx` — pass the Earth group ref / radius so `geoMath` uses the live scale (currently `radius={2.0}` + `lifeScale 1.05`).
- `src/app/scene/genesis/GenesisCameraController.tsx` — allow the zoom-ladder flight target to be a surface lat/lon (existing `cosmos-navigate` lookAt works; add pitch limit and L6 park).
- `src/app/scene/genesis/ExplorationController.ts` — pause ambient waypoints while a camera or street view is open (cinematic owner already covers flights; extend the guard to `cameraPanelOpen`).
- `src/core/earth/EarthTools.ts` — optional `target: "scene" | "core"` on `earth.navigate`.
- `src/core/Bootstrap.ts` — `registerEarthCameraTools()` beside `registerEarthTools()`.
- `src/core/projects/AgentSupervision.ts` — add the new registration to the supervised list (same place `registerEarthTools` is listed).
- `package.json` — add `hls.js` (and `rbush` only if Heru prefers it to the geohash helper).

## 13. Design questions only Heru can answer

1. **Cesium — yes or no?** Default design: no (Three.js only, §11). Yes means a second engine/canvas or swapping the Earth renderer, plus Cesium ion terms if default imagery/terrain is used.
2. **Basemap imagery at street/city scale:** self-hosted OSM vector tiles (ODbL, needs a small tile build), a free-tier tile provider, or vector-only lines (no raster basemap) until a satellite source is chosen? Which satellite source is acceptable (NASA GIBS public domain vs paid imagery)?
3. **FL511 list source:** is the unofficial ArcGIS mirror acceptable as a *bootstrap list only* (positions from it, status always from our own probes), given fl511.com returns 403 from this server environment? Or should the official list be fetched only from the visitor's browser/another host?
4. **Mapillary:** do you want a Mapillary developer token (free, CC BY-SA + commercial terms) for 360 street imagery, or KartaView only (no token, thinner coverage)?
5. **Street viewer placement:** may the street photo/360 viewer be an overlay layer inside the Earth container (replacing the 3D view while open, with "Back to Earth"), or must it be drawn in 3D on the globe (panorama sphere in the Three.js scene)?
6. **HLS live video:** snapshot-first everywhere, with HLS only when the provider publishes a public playlist that plays without authorisation — confirm that snapshot-only Florida cameras still count as "real feed verified" for acceptance.
