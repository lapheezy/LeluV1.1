# Compatibility matrix (piece 2)

All fields from the mission's unified camera schema are covered at the bottom (which repo supplies each).

## Matrix

| Repo | What it gives LÉLU | Licence | Key needed | Live feed proven | Licence-safe to display | Extractable parts (services, adapters, schemas, components) | Risk | Decision |
|---|---|---|---|---|---|---|---|---|
| GoSlowPoke168/Argus | Aggregated global camera registry (claimed 215k), HLS playback + snapshot fallback, deck.gl map | MIT | No | No (not tested; registry not cleared) | No — includes consumer IP-camera portals | Concept of snapshot fallback for HLS (`hls.js` usage); nothing else used | Privacy/terms: `ipcamlive`/`opencctv` household cameras; 43 MB archive GeoJSON | **REJECT** |
| thevibegarage/globescope | Camera ingestion pattern, liveness sweep (online/stale/offline/unknown + placeholder detection), bbox query API, media proxy with per-camera TTL, attribution/licence columns | MIT | Only optional Windy (free key) for its webcam source | Its sources are US-state 511/Caltrans/CR511/TfL/etc.; no Florida; not run here | Yes for the code; data follows each source's licence (its rows carry `attribution`, `license`) | `cameras` table schema; status state machine; TTL/`Cache-Control` policy; `placeholder_sigs` idea; `pool()`; `Source` adapter shape (`id,label,attribution,license,home,fetchAll()`) | Young (2★, 3 days of commits), Node ≥ 24, no SSRF allowlist in proxy | **EXTRACT ONLY** |
| anaghNathwani/openCAM | Nothing — repo not found | n/a | n/a | n/a | n/a | none | Unverifiable | **REJECT** |
| JamesDillonDev/openhighways | Provider abstraction, normalised camera models, on-demand image proxy, per-source poll/snapshot flags, attribution | MIT | No (optional `TFL_APP_KEY`) | UK sources only; not run here | Yes for code; source data under each agency's terms | `Source` ABC (`discover_cameras/get_camera/get_latest_image/metadata`, `keep_snapshots`, `poll_interval_seconds`); `SourceCamera`/`CameraRecord` (`master_id`, `source`, `internal_id`, `name`, `road`, `direction`, `latitude`, `longitude`, `image_url`, `active`, `last_seen`); `/api/cameras/<id>/image` on-demand proxy | Python + OpenCV vehicle counting not needed; UK-only | **EXTRACT ONLY** |
| Mapillary API + viewer (`mapillary-js`) | Street-level and 360 imagery, GPS sequences, coverage, capture dates | Viewer MIT; imagery **CC BY-SA 4.0**; commercial use has extra terms | **Yes** — free client token (Graph API); tiles also need token | API reachable; no-token probe returned 500 "Invalid OAuth 2.0 Access Token" (expected) | Yes with attribution + share-alike; no mirroring; expiring thumbnail URLs | Optional street-imagery adapter (image key → fresh URL → display) + MIT viewer component or own WebGL panorama view; sequence metadata (captured_at, compass angle, geometry) | Token + attribution obligations; cover varies; historical only; beta viewer | **EXTRACT ONLY** (optional source, second to KartaView) |
| KartaView | Street-level imagery, sequences, coverage, historical dates | Imagery **CC BY-SA 4.0**, credit "© Grab and KartaView Contributors"; backend proprietary | No for read (100 req/h); optional token → 1000 req/h | Not proven here: `api.openstreetcam.org` → HTTP 000 from the VM | Yes with credit + share-alike; no mirroring | Street-imagery adapter (bbox/radius query → photo URLs → credit line); fallback street source | Endpoint unreachable from this VM; coverage sparse; timestamps unreliable | **EXTRACT ONLY** (optional source, first to try) |
| CesiumGS/cesium | 3D Earth foundation: globe, terrain, imagery layers, coordinate transforms, 3D tiles/buildings, markers, entity layers, camera flights | Apache-2.0 (engine) | No for engine; **Cesium ion** token for default imagery/terrain/buildings (free quota, paid tiers) | n/a (not a feed) | Engine yes; imagery per its own licence | Either adopt as the Earth-surface renderer (its own WebGL canvas in the same page, synchronised camera/zoom state) or extract nothing and keep Three.js | Second engine beside Three.js CORE; bundle size (~131 MB package, tree-shaken still large); ion terms | **EXTRACT ONLY by default; ADOPT only on Heru's yes** (see design trade-off) |

No repo in this list conflicts with LÉLU's rules: none uses LangChain/LangGraph or Anthropic, none mandates a paid API. Cesium ion and Mapillary commercial use are the only "paid/terms" items and both are avoidable (self-hosted open imagery; KartaView only).

## Unified camera schema → field suppliers

| Schema field | Supplied by | Source of the value in practice |
|---|---|---|
| `id` (unique) | globescope (`source:native_id`), openhighways (`master_id` + `source` + `internal_id`) | our registry: `fdot-511:<ID>` from the FL511 list (e.g. `fdot-511:2544`), `kartaview:<id>`, `mapillary:<key>` |
| `provider` | globescope (`source`), openhighways (`source`) | `fdot-fl511`, `fdot-arcgis-mirror`, `kartaview`, `mapillary` |
| `lat`, `lon` | FL511 list (`LATITUDE`, `LONGITUDE`), openhighways `latitude/longitude`, KartaView/Mapillary geometry | real provider-returned positions only (FL511 sample: 28.06788, −82.45447) |
| `country`, `region`, `city`, `street` | FL511 (`COUNTY`, `HIGHWAY`, `DESCRIPT`), openhighways (`road`), reverse geocode (Nominatim) for street/city | `US` / `Florida` / `Hillsborough` / `Dale Mabry Hwy` |
| `name` | FL511 `DESCRIPT`, globescope `name`, openhighways `name` | "I-275 at Fletcher Ave" |
| `category` | globescope `kind`, our mapping | `highway`, `city`, `webcam`, `street-imagery` |
| `stream_url` | FL511 video URL (HLS where published), globescope `stream_url`, openhighways `image_url` | per-camera HLS when playable and authorised; else null |
| `snapshot_url` | FL511 `IMAGE` (DIVAS jpg), openhighways `image_url` | `https://images-dis.divas.cloud/DGI/chan-10927_h.jpg` |
| `media_format` | globescope (`stream_url` vs `image_url`, content-type check), openhighways | `jpeg`, `hls`, `mp4` |
| `last_verified` (verified time) | globescope `checked_at`, `ok_at`, `http_code`, `bytes`, `frame_hash`, `changed_at`; openhighways `last_seen` | our liveness sweep (HTTP status + image magic + frame hash) |
| `status` | globescope state machine (`online/stale/offline/unknown` + `placeholder`), openhighways `active` | live / stale / offline / unknown (rules in design) |
| `update_interval` | globescope `refresh_sec`, openhighways `poll_interval_seconds`; observed from DIVAS `Last-Modified` (~2 min) | seconds; drives cache TTL and freshness thresholds |
| `direction` / viewing metadata | FL511 `DIRECTION` (N/S/E/W), openhighways `direction`; Mapillary `compass_angle`; KartaView `heading` | `"S"`, `"N"`, compass degrees for 360 |
| `attribution` / licensing | globescope `attribution`, `license` columns; openhighways source metadata; KartaView terms; Mapillary terms | "FDOT / FL511", "© Grab and KartaView Contributors (CC BY-SA 4.0)", "© Mapillary contributors (CC BY-SA 4.0)" |
| `access_restrictions` | FL511 terms ("Video and images are neither stored nor recorded"; HLS may require authorisation), openhighways `keep_snapshots`, Mapillary commercial terms | flags: `no_recording`, `on_demand_only`, `requires_token`, `public` |

Fields the FL511 list source does not carry and that our registry fills: `category` (mapped from `HIGHWAY` being a route vs "for City of Tampa cameras"), normalised `city`/`street` (reverse geocode once per camera, cached), `media_format` (probed once per camera), `status` (only from our own liveness probe — the mirror's `TIMESTAMP` is stale and must never be used as status).
