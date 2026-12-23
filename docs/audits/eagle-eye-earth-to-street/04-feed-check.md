# Real feed check — read-only, no code merged (piece 2, item F)

Run 2026-12-22 21:05–21:15 UTC from the cloud VM (Linux, curl, normal desktop User-Agent). Read-only GETs; no auth bypassed; no private camera touched.

## 1. fl511.com (official FL511, Florida DOT) — **bot-blocked from this VM**

| Request | Result |
|---|---|
| `GET https://fl511.com/` | **HTTP 403**, 919 B, `server: CloudFront`, `x-cache: Error from cloudfront` |
| `GET https://fl511.com/cctv`, `/map`, `/robots.txt` | **HTTP 403** (same CloudFront error page) |
| `POST https://fl511.com/List/GetData/Cameras` (DataTables query, browser headers) | **HTTP 403** (same) |
| `GET https://fl511.com/map/Cctv/1` (snapshot path) | **HTTP 403** (same) |

Plain statement: **fl511.com blocks this client at the CDN (CloudFront) for every path**, so the official list, the snapshot path and any HLS playlist were **not** verified here. That path is **unproven** from this environment and must be re-tested from the real runtime/visitor network in piece 3/6. Nothing was done to evade the block (no proxy rotation, no forged cookies).

## 2. FL511 public GIS mirror (ArcGIS Online) — **reachable, HTTP 200**

Service: `https://services.arcgis.com/3wFbqsFPLeKqOlIK/arcgis/rest/services/FL511_Traffic_Cameras/FeatureServer/0`
Item `8c0046dd833347bea1c39decec1d3abb` — title "FL511_Traffic_Cameras", owner `jray5500`, type Feature Service, snippet "Traffic Cameras from FL 511", created/modified 2022-03-08, `licenseInfo` empty, `termsOfUse: None`, capabilities `Query`, max record count 2000. **Unofficial mirror.**

Fields: `ID, DESCRIPT, COUNTY, HIGHWAY, DIRECTION, LATITUDE, LONGITUDE, TIMESTAMP, IMAGE`.

| Query | Result |
|---|---|
| `where=1=1&returnCountOnly=true` | **count = 4057** |
| `COUNTY LIKE '%Hills%'` | 261 |
| `HIGHWAY LIKE '%I-4%'` | 211 (statewide) |
| `HIGHWAY LIKE '%I-75%'` | 578 (statewide) |
| `DESCRIPT LIKE '%Dale Mabry%'` | 8 |
| `max(TIMESTAMP)` | "10/21/2020 4:55:00 PM" (a sample row: "07/20/2026 8:23:10 PM") → **the mirror's timestamp field is stale and must not be used as status/freshness** |

Real rows returned (unedited):

- I-275, Hillsborough — `{"ID":"2938","DESCRIPT":"I-275 at Fletcher Ave","COUNTY":"Hillsborough","HIGHWAY":"I-275","DIRECTION":"N","LATITUDE":28.06788,"LONGITUDE":-82.45447,"TIMESTAMP":"07/20/2026 8:12:06 PM","IMAGE":"https://images-dis.divas.cloud/DGI/chan-10927_h.jpg"}`
- I-275, Hillsborough — `{"ID":"3276","DESCRIPT":"I-275 SB at I-4","COUNTY":"Hillsborough","HIGHWAY":"I-275","DIRECTION":"S","LATITUDE":27.96464,"LONGITUDE":-82.45341,"IMAGE":"https://images-dis.divas.cloud/DGI/chan-11086_h.jpg"}`
- I-4, Hillsborough — `{"ID":"3172","DESCRIPT":"I-4 W of Branch Forbes Rd","COUNTY":"Hillsborough","HIGHWAY":"I-4","DIRECTION":"E","LATITUDE":28.027105,"LONGITUDE":-82.203505,"IMAGE":"https://images-dis.divas.cloud/DGI/chan-11090_h.jpg"}`
- I-75, Hillsborough — `{"ID":"1114","DESCRIPT":"SB north of Big Bend Rd","COUNTY":"Hillsborough","HIGHWAY":"I-75","DIRECTION":"S","LATITUDE":27.805517,"LONGITUDE":-82.35293,"IMAGE":"https://images-dis.divas.cloud/DGI/chan-11045_h.jpg"}`
- Dale Mabry — `{"ID":"1043","DESCRIPT":"Dale Mabry at Hillsborough Ave","COUNTY":"Hillsborough","HIGHWAY":"for City of Tampa cameras","DIRECTION":"N","LATITUDE":27.995833,"LONGITUDE":-82.505,"IMAGE":"https://images-dis.divas.cloud/DGI/chan-10182_h.jpg"}`; also `828`/`829` I-275 at Dale Mabry (27.955132, −82.505893 / 27.95481, −82.50508), `1267` Gandy at Dale Mabry Hwy (27.893438, −82.506656), `836` Dale Mabry at Cherry St, `837` Dale Mabry at Tampa Bay Blvd, `841` Dale Mabry at Lemon St.

## 3. FDOT DIVAS snapshot host (the `IMAGE` URLs) — **live, verified**

`GET https://images-dis.divas.cloud/DGI/chan-10927_h.jpg` (I-275 at Fletcher Ave):

```
HTTP/1.1 200 OK
content-type: image/jpeg
content-length: 37795
last-modified: Tue, 22 Dec 2026 21:11:14 GMT
server: Microsoft-IIS/10.0
```

- `file`: JPEG baseline 720×480; magic `ffd8ffee`… valid JPEG.
- Second fetch 20 s later: identical bytes (SHA-1 `d882791a8b9ea53128154b9724f08e7ca5518986`) with the same `Last-Modified` → the frame did not change within 20 s.

Five more channels probed at the same moment:

| Camera | URL | Result | Last-Modified |
|---|---|---|---|
| I-275 SB at I-4 (`3276`) | `/DGI/chan-11086_h.jpg` | HTTP 200, 56,709 B, image/jpeg | 21:11:17 GMT |
| I-4 W of Branch Forbes Rd (`3172`) | `/DGI/chan-11090_h.jpg` | HTTP 200, 77,655 B, image/jpeg | 21:11:21 GMT |
| I-75 SB north of Big Bend Rd (`1114`) | `/DGI/chan-11045_h.jpg` | HTTP 200, 44,808 B, image/jpeg | 21:11:20 GMT |
| I-275 at Dale Mabry SB (`828`) | `/DGI/chan-4487_h.jpg` | HTTP 200, 52,339 B, image/jpeg | **21:13:32 GMT** (refreshed after the 21:11 batch → ~2 min cadence) |
| I-275 SB ramp from SR-60 (`2847`) | `/DGI/chan-10914_h.jpg` | HTTP 200, 38,786 B, image/jpeg | 21:11:13 GMT |
| Dale Mabry at Hillsborough Ave (`1043`) | `/DGI/chan-10182_h.jpg` | **HTTP 404** (text/html) | — |

Conclusion: **a real Florida camera feed is verified** — FDOT DIVAS JPEG snapshots for Tampa I-275 / I-4 / I-75 / Dale Mabry, HTTP 200, fresh `Last-Modified` (today, ~2 min cadence), no key, no auth. Also proven: the unofficial mirror's channel ids are partly stale (1 of 7 tested 404), so each mirror row must be verified against the image host before being shown.

HLS/stream playback: **not proven**. The ArcGIS mirror carries no stream URL, and the official list that carries `videoUrl` is blocked here (§1). Marked unproven.

## 4. Street imagery providers

| Provider | Request | Result |
|---|---|---|
| Mapillary Graph API | `GET https://graph.mapillary.com/images?fields=id&bbox=-82.5,27.9,-82.4,28.0&limit=1` (no token) | **HTTP 500**, `{"error":{"message":"Invalid OAuth 2.0 Access Token","code":190}}` → token required (free client token), unproven without one |
| KartaView API | `GET https://api.openstreetcam.org/2.0/sequence/?lat=27.95&lng=-82.46&radius=200` | **HTTP 000** (connection failed/timeout from this VM) → **unproven here**; retry from the runtime in piece 4 |

## 5. What this means for piece 3

- Build the registry on the **FL511 official list first** (retest reachability from the runtime), with the **ArcGIS mirror as bootstrap** (ids, positions, names) and the **DIVAS image host as the liveness/snapshot path** (verified working).
- Never use the mirror's `TIMESTAMP` for status; the liveness sweep comes from our own probes of the `IMAGE` URL (HTTP status, JPEG magic, frame hash, `Last-Modified`).
- Keep HLS playback behind a "proven playable" gate; snapshot-only cameras are fully usable (labelled LIVE CAMERA when the frame hash changes / `Last-Modified` is fresh, LATEST SNAPSHOT when it stops).
