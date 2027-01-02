/**
 * ==========================================================
 * LÉLU — ZODIAC TRANSIT DOCK
 *
 * The live readout for the zodiac in the cosmos: the rising sign with degrees and minutes, the
 * Midheaven, every body at its true degree and minute, and the current transits to the natal chart.
 * It appears when the camera is near the zodiac (or when asked for with the
 * "lelu-zodiac-open" event) and refreshes from the shared live sky every 10 seconds.
 *
 * Birth data and the place you are in are ENTERED here and kept on the device. Nothing is assumed:
 * with no place there is no rising sign, and with no birth data there is no natal chart.
 *
 * Readability (2026-12-26, Heru): the card has no borders or boxed cells, every readout sits on its
 * own airy line with the sign name written out, and the secondary detail (house cusps and live
 * transits) waits behind one button instead of crowding the first screen.
 * ==========================================================
 */
import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLiveSky } from "../../../../core/astro/useLiveSky";
import { getLiveSky, getNatalSettings, setNatalSettings, setObserverPlace } from "../../../../core/astro/liveSky";
import { BODY_META, formatLongitude, toSignPosition, type BodyId } from "../../../../core/astro/ephemeris";
import { findPlace, type PlaceMatch } from "../../../../core/astro/geocode";
import { validateNatal, type NatalSettings } from "../../../../core/astro/natal";
import { getZodiacFocus, subscribeZodiacFocus } from "./zodiacFocus";
import { ZODIAC_VIEW } from "./zodiacView";
import { claimCinematicCamera } from "../cameraOwnership";

const box: CSSProperties = {
  position: "fixed", left: 8, right: 8, top: 128, zIndex: 40, maxWidth: 460, margin: "0 auto",
  background: "rgba(6, 10, 26, 0.88)", borderRadius: 20,
  color: "#dbeafe", fontFamily: "system-ui, sans-serif", fontSize: 13, backdropFilter: "blur(10px)",
  boxShadow: "0 10px 34px rgba(0, 0, 0, 0.38)", pointerEvents: "auto",
};
const btn = (primary = false): CSSProperties => ({
  minHeight: 36, padding: "0 10px", borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: "pointer",
  border: `1px solid ${primary ? "rgba(103,232,249,0.7)" : "rgba(148,163,184,0.3)"}`,
  background: primary ? "rgba(56,189,248,0.2)" : "rgba(15,23,42,0.7)", color: primary ? "#e0f7ff" : "#cbd5f5",
  touchAction: "manipulation",
});
const linkBtn: CSSProperties = {
  all: "unset", display: "inline-flex", alignItems: "center", minHeight: 36, marginTop: 10,
  cursor: "pointer", color: "#8fd8ee", fontSize: 12.5, fontWeight: 600, touchAction: "manipulation",
};
const input: CSSProperties = {
  minHeight: 36, borderRadius: 8, border: "1px solid rgba(148,163,184,0.35)", background: "rgba(2,6,23,0.8)",
  color: "#e6f2ff", padding: "0 8px", fontSize: 13, width: "100%", boxSizing: "border-box",
};
const sectionLabel: CSSProperties = {
  color: "#8fb4dd", fontSize: 10, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase",
};
const list: CSSProperties = { display: "grid", gap: 5, marginTop: 8, fontSize: 12.5, lineHeight: 1.5 };
const rowStyle: CSSProperties = { display: "flex", alignItems: "baseline", gap: 8, whiteSpace: "nowrap" };
const signText: CSSProperties = { color: "#a9c3e2" };
const houseText: CSSProperties = { color: "#7aa6d6", marginLeft: "auto", paddingLeft: 4 };

const pad2 = (n: number) => String(n).padStart(2, "0");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const utc = (ms: number) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())} UTC`; };
const dm = (lon: number) => { const p = toSignPosition(lon); return `${p.degree}°${pad2(p.minutes)}′`; };

function BirthForm({ onDone }: { onDone: () => void }) {
  const current = getNatalSettings();
  const [name, setName] = useState(current?.name ?? "");
  const [date, setDate] = useState(current?.date ?? "");
  const [time, setTime] = useState(current?.time ?? "");
  const [place, setPlace] = useState(current?.place ?? "");
  const [lat, setLat] = useState(current ? String(current.latitude) : "");
  const [lon, setLon] = useState(current ? String(current.longitude) : "");
  const [tz, setTz] = useState(current?.timeZone ?? "");
  const [matches, setMatches] = useState<PlaceMatch[]>([]);
  const [msg, setMsg] = useState("");

  const find = async () => {
    setMsg("Looking…");
    try {
      const m = await findPlace(place);
      setMatches(m);
      setMsg(m.length ? "Pick the right place." : "No match — type latitude, longitude and time zone by hand.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Lookup failed — type the values by hand."); }
  };
  const pick = (m: PlaceMatch) => {
    setPlace(m.label); setLat(String(m.latitude)); setLon(String(m.longitude)); setTz(m.timeZone); setMatches([]); setMsg("");
  };
  const save = () => {
    const n: NatalSettings = { name: name.trim() || undefined, date, time, place: place.trim(), latitude: Number(lat), longitude: Number(lon), timeZone: tz.trim() };
    const err = lat === "" || lon === "" ? "Latitude and longitude are needed." : validateNatal(n);
    if (err) { setMsg(err); return; }
    setNatalSettings(n);
    onDone();
  };

  return (
    <div data-testid="zodiac-birth-form" style={{ display: "grid", gap: 8, marginTop: 10 }}>
      <div style={{ color: "#9fc8ff" }}>Birth data stays on this device. Nothing is assumed.</div>
      <input aria-label="Name (optional)" placeholder="Name (optional)" style={input} value={name} onChange={(e) => setName(e.target.value)} />
      <div style={{ display: "flex", gap: 8 }}>
        <input aria-label="Birth date" type="date" style={input} value={date} onChange={(e) => setDate(e.target.value)} />
        <input aria-label="Birth time" type="time" style={input} value={time} onChange={(e) => setTime(e.target.value)} />
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <input aria-label="Birth place" placeholder="Birth place, e.g. Lagos" style={input} value={place} onChange={(e) => setPlace(e.target.value)} />
        <button type="button" style={btn()} onClick={find}>Find</button>
      </div>
      {matches.map((m) => (
        <button key={`${m.label}${m.latitude}`} type="button" style={{ ...btn(), textAlign: "left" }} onClick={() => pick(m)}>
          {m.label} · {m.latitude.toFixed(2)}, {m.longitude.toFixed(2)} · {m.timeZone}
        </button>
      ))}
      <div style={{ display: "flex", gap: 8 }}>
        <input aria-label="Latitude" placeholder="Latitude" inputMode="decimal" style={input} value={lat} onChange={(e) => setLat(e.target.value)} />
        <input aria-label="Longitude (east +)" placeholder="Longitude (east +)" inputMode="decimal" style={input} value={lon} onChange={(e) => setLon(e.target.value)} />
      </div>
      <input aria-label="Time zone" placeholder="Time zone, e.g. Africa/Lagos" style={input} value={tz} onChange={(e) => setTz(e.target.value)} />
      {msg ? <div style={{ color: "#ffd27a" }}>{msg}</div> : null}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" style={btn(true)} onClick={save}>Save birth data</button>
        {current ? <button type="button" style={btn()} onClick={() => { setNatalSettings(null); onDone(); }}>Remove birth data</button> : null}
        <button type="button" style={btn()} onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

function PlaceForm({ onDone }: { onDone: () => void }) {
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const device = () => {
    if (!navigator.geolocation) { setMsg("This device cannot share its location."); return; }
    setMsg("Asking the device…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setObserverPlace({ label: "My location", latitude: p.coords.latitude, longitude: p.coords.longitude, source: "device" }); onDone(); },
      () => setMsg("Location was not shared. Type a place instead."),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  };
  const manual = () => {
    const la = Number(lat), lo = Number(lon);
    if (lat === "" || lon === "" || !(la >= -90 && la <= 90) || !(lo >= -180 && lo <= 180)) { setMsg("Latitude −90…90 and longitude −180…180 (east +)."); return; }
    setObserverPlace({ label: name.trim() || `${la.toFixed(2)}, ${lo.toFixed(2)}`, latitude: la, longitude: lo, source: "entered" });
    onDone();
  };
  const natal = getNatalSettings();
  return (
    <div data-testid="zodiac-place-form" style={{ display: "grid", gap: 8, marginTop: 10 }}>
      <div style={{ color: "#9fc8ff" }}>The rising sign depends on where you stand. Choose one.</div>
      <button type="button" style={btn(true)} onClick={device}>Use my device location</button>
      <button type="button" style={btn()} onClick={() => { setObserverPlace(null); onDone(); }}>Use Tampa (default)</button>
      {natal ? <button type="button" style={btn()} onClick={() => { setObserverPlace({ label: natal.place, latitude: natal.latitude, longitude: natal.longitude, source: "birthplace" }); onDone(); }}>Use my birthplace ({natal.place})</button> : null}
      <input aria-label="Place name" placeholder="Name (optional)" style={input} value={name} onChange={(e) => setName(e.target.value)} />
      <div style={{ display: "flex", gap: 8 }}>
        <input aria-label="Observer latitude" placeholder="Latitude" inputMode="decimal" style={input} value={lat} onChange={(e) => setLat(e.target.value)} />
        <input aria-label="Observer longitude" placeholder="Longitude (east +)" inputMode="decimal" style={input} value={lon} onChange={(e) => setLon(e.target.value)} />
      </div>
      {msg ? <div style={{ color: "#ffd27a" }}>{msg}</div> : null}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" style={btn()} onClick={manual}>Use these coordinates</button>
        <button type="button" style={btn()} onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}

export default function ZodiacTransitDock() {
  const sky = useLiveSky();
  const near = useSyncExternalStore(subscribeZodiacFocus, getZodiacFocus, getZodiacFocus);
  const [forced, setForced] = useState(false);
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [detail, setDetail] = useState(false);
  const [form, setForm] = useState<null | "birth" | "place">(null);
  // Sit just under the header strip and the Eagle Eye readout, which grows with its text.
  const [top, setTop] = useState(128);
  // And stop above the workspace pill and the chat composer, measured live so the card never covers them.
  const [limit, setLimit] = useState(600);
  useEffect(() => {
    const measure = () => {
      let t = 128;
      for (const el of document.querySelectorAll<HTMLElement>('[data-testid="eagle-eye-readout"], [data-testid="eagle-eye-filter"]')) {
        const b = el.getBoundingClientRect();
        if (b.height > 0) t = Math.max(t, Math.round(b.bottom + 8));
      }
      setTop((prev) => (prev === t ? prev : t));
      let bottom = window.innerHeight - 210;
      for (const sel of ["[data-workspace-pill]", "[data-lelu-composer]"]) {
        const el = document.querySelector<HTMLElement>(sel);
        if (!el) continue;
        const b = el.getBoundingClientRect();
        if (b.height > 0) bottom = Math.min(bottom, Math.round(b.top));
      }
      bottom -= 10;
      setLimit((prev) => (prev === bottom ? prev : bottom));
    };
    measure();
    const id = window.setInterval(measure, 400);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const show = () => {
      setForced(true);
      // Fly to the whole zodiac, claiming the camera the way every reveal does so autonomous drift does not pull it back.
      claimCinematicCamera();
      window.dispatchEvent(new CustomEvent("cosmos-navigate", { detail: { pos: ZODIAC_VIEW.pos, lookAt: ZODIAC_VIEW.lookAt } }));
    };
    window.addEventListener("lelu-zodiac-open", show);
    return () => window.removeEventListener("lelu-zodiac-open", show);
  }, []);
  // Tools and proofs read the live numbers here: plain text, the same strings the card shows.
  useEffect(() => {
    (window as unknown as { __leluSky?: () => unknown }).__leluSky = () => {
      const s = getLiveSky();
      return {
        at: new Date(s.at).toISOString(),
        observer: s.observer,
        rising: s.angles ? formatLongitude(s.angles.ascendant, true) : null,
        midheaven: s.angles ? formatLongitude(s.angles.midheaven, true) : null,
        bodies: Object.fromEntries(s.bodies.map((b) => [b.id, formatLongitude(b.longitude, true) + (b.retrograde ? " R" : "")])),
        natal: s.natal ? {
          at: s.natal.at.toISOString(),
          settings: s.natal.settings,
          rising: formatLongitude(s.natal.angles.ascendant, true),
          midheaven: formatLongitude(s.natal.angles.midheaven, true),
          bodies: Object.fromEntries(s.natal.bodies.map((b) => [b.id, formatLongitude(b.longitude, true) + (b.retrograde ? " R" : "") + ` H${s.natal!.houseOfBody[b.id]}`])),
          houses: s.natal.houses.system,
          cusps: s.natal.houses.cusps.map((c) => formatLongitude(c)),
        } : null,
        transitNatalHouse: s.transitNatalHouse,
        aspects: s.aspects.slice(0, 12).map((a) => ({ ...a, orbDeg: a.orb })),
      };
    };
  }, []);

  // Once the camera has arrived, the readout follows the camera: leaving the zodiac hides it again.
  useEffect(() => { if (near && forced) setForced(false); }, [near, forced]);

  if (!near && !forced) return null;
  if (typeof document === "undefined") return null;

  const asc = sky.angles?.ascendant;
  const mc = sky.angles?.midheaven;
  const natal = sky.natal;

  const card = (
    <div data-testid="zodiac-transit-dock" style={{ ...box, top }}>
      <div style={{ display: "flex", alignItems: "center" }}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          style={{ all: "unset", display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0, boxSizing: "border-box", padding: "14px 16px", cursor: "pointer", touchAction: "manipulation" }}
        >
          <span style={{ color: "#67e8f9", fontWeight: 700, letterSpacing: "0.12em", fontSize: 10, whiteSpace: "nowrap" }}>✦ ZODIAC · LIVE</span>
          <span data-testid="zodiac-rising" style={{ flex: 1, textAlign: "right", fontWeight: 700, color: "#ffe9b0", fontSize: 14, whiteSpace: "nowrap" }}>
            {asc !== undefined
              ? `↑ ${sky.ascendant!.symbol} ${formatLongitude(asc).replace(/^(\d+°) (\S+) (\d+′)$/, "$1$3 $2")}`
              : "↑ set your place"}
          </span>
          <span style={{ color: "#7aa6d6" }}>{open ? "▴" : "▾"}</span>
        </button>
        {open ? (
          <button type="button" aria-label="Place, houses and natal chart" aria-expanded={more} onClick={() => setMore((m) => !m)} style={{ ...btn(more), minHeight: 32, minWidth: 40, marginRight: 12 }}>⋯</button>
        ) : null}
      </div>

      {open ? (
        <div style={{ padding: "2px 16px 18px", boxSizing: "border-box", maxHeight: `max(150px, ${limit - top - 62}px)`, overflowY: "auto" }}>
          <div data-testid="zodiac-live-place" style={sectionLabel}>
            Live sky · {sky.observer ? sky.observer.label : "no place set"}
          </div>
          {asc !== undefined && mc !== undefined && sky.houses ? (
            <div style={{ display: "grid", gap: 5, marginTop: 8 }}>
              <div style={{ fontSize: 14, whiteSpace: "nowrap" }}>
                <span style={{ color: "#ffd27a", fontWeight: 700 }}>Rising</span>{" "}
                <b>{sky.ascendant!.symbol} {sky.ascendant!.degree}°{pad2(sky.ascendant!.minutes)}′{pad2(sky.ascendant!.seconds)}″ {sky.ascendant!.sign}</b>
              </div>
              <div style={{ fontSize: 13, whiteSpace: "nowrap" }}>
                <span style={{ color: "#9fe6ff", fontWeight: 700 }}>Midheaven</span>{" "}
                <b>{sky.midheaven!.symbol} {sky.midheaven!.degree}°{pad2(sky.midheaven!.minutes)}′{pad2(sky.midheaven!.seconds)}″ {sky.midheaven!.sign}</b>
              </div>
            </div>
          ) : (
            <div style={{ color: "#ffd27a", marginTop: 8 }}>No rising sign yet: it needs where you are standing.</div>
          )}

          <div style={{ ...sectionLabel, marginTop: 16 }}>Planets now</div>
          <div data-testid="zodiac-bodies" style={list}>
            {sky.bodies.map((b) => {
              const p = b.position;
              const natalHouse = sky.transitNatalHouse[b.id];
              return (
                <div key={b.id} style={rowStyle}>
                  <span style={{ color: "#ffe9b0", width: 16, textAlign: "center" }}>{b.symbol}</span>
                  <span style={{ color: "#c7dcf7" }}>{b.name}</span>
                  <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>
                    <b>{p.degree}°{pad2(p.minutes)}′</b> <span style={signText}>{p.symbol} {p.sign}</span>
                  </span>
                  {b.retrograde ? <span style={{ color: "#ff9a9a" }}>℞</span> : null}
                  {natalHouse ? <span style={{ ...houseText, marginLeft: 0, paddingLeft: 0, width: 26, textAlign: "right" }}>H{natalHouse}</span> : null}
                </div>
              );
            })}
          </div>

          {natal ? (
            <div data-testid="zodiac-natal" style={{ marginTop: 20 }}>
              <div style={sectionLabel}>
                Natal chart{natal.settings.name ? ` · ${natal.settings.name}` : ""}
              </div>
              <div style={{ color: "#c7dcf7", marginTop: 7 }}>
                {natal.settings.date} {natal.settings.time} · {natal.settings.place}
              </div>
              <div style={{ color: "#8fb4dd", fontSize: 12, marginTop: 2 }}>
                Birth instant {utc(natal.at.getTime())} · {natal.houses.system} houses
              </div>
              <div style={{ display: "grid", gap: 5, marginTop: 8 }}>
                <div style={{ fontSize: 14, whiteSpace: "nowrap" }}>
                  <span style={{ color: "#ffd27a", fontWeight: 700 }}>Birth rising</span>{" "}
                  <b>{toSignPosition(natal.angles.ascendant).symbol} {formatLongitude(natal.angles.ascendant, true)}</b>
                </div>
                <div style={{ fontSize: 13, whiteSpace: "nowrap" }}>
                  <span style={{ color: "#9fe6ff", fontWeight: 700 }}>Midheaven</span>{" "}
                  <b>{toSignPosition(natal.angles.midheaven).symbol} {formatLongitude(natal.angles.midheaven)}</b>
                </div>
              </div>
              <div style={{ ...sectionLabel, marginTop: 16 }}>Birth sky</div>
              <div data-testid="zodiac-natal-bodies" style={list}>
                {natal.bodies.map((b) => {
                  const p = b.position;
                  return (
                    <div key={b.id} style={rowStyle}>
                      <span style={{ color: "#ffe9b0", width: 16, textAlign: "center" }}>{b.symbol}</span>
                      <span style={{ color: "#c7dcf7" }}>{b.name}</span>
                      <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>
                        <b>{p.degree}°{pad2(p.minutes)}′</b> <span style={signText}>{p.symbol} {p.sign}</span>
                      </span>
                      {b.retrograde ? <span style={{ color: "#ff9a9a" }}>℞</span> : null}
                      <span style={{ ...houseText, marginLeft: 0, paddingLeft: 0, width: 26, textAlign: "right" }}>H{natal.houseOfBody[b.id]}</span>
                    </div>
                  );
                })}
              </div>

              <button type="button" onClick={() => setDetail((d) => !d)} aria-expanded={detail} style={linkBtn}>
                {detail ? "Hide house cusps and transits" : "Show house cusps and transits"}
              </button>

              {detail ? (
                <>
                  <div style={{ ...sectionLabel, marginTop: 14 }}>
                    House cusps · {natal.houses.system}{natal.houses.note ? ` — ${natal.houses.note}` : ""}
                  </div>
                  <div data-testid="zodiac-natal-houses" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 14, rowGap: 5, marginTop: 8, fontSize: 12.5, lineHeight: 1.5 }}>
                    {natal.houses.cusps.map((c, i) => {
                      const p = toSignPosition(c);
                      return (
                        <div key={i} style={{ whiteSpace: "nowrap" }}>
                          <span style={{ color: "#7aa6d6", display: "inline-block", width: 20 }}>{i + 1}</span>
                          <b>{dm(c)}</b> <span style={signText}>{p.symbol} {p.sign}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div style={{ ...sectionLabel, marginTop: 16 }}>Live transits to natal</div>
                  <div data-testid="zodiac-transits" style={list}>
                    {sky.aspects.slice(0, 8).map((a) => (
                      <div key={`${a.transit}-${a.natal}-${a.type}`} style={{ color: "#cfe8ff", lineHeight: 1.5 }}>
                        {BODY_META[a.transit as BodyId].symbol} {cap(a.transit)} {a.type} natal {BODY_META[a.natal as BodyId].symbol} {cap(a.natal)} ·{" "}
                        {Math.floor(a.orb)}°{pad2(Math.floor((a.orb % 1) * 60))}′ {a.applying ? "applying" : "separating"}
                      </div>
                    ))}
                    {sky.aspects.length === 0 ? <div style={{ color: "#7aa6d6" }}>No close transits to the natal chart right now.</div> : null}
                  </div>
                </>
              ) : null}
            </div>
          ) : (
            <div data-testid="zodiac-no-natal" style={{ marginTop: 16, color: "#9fc8ff" }}>
              <p style={{ margin: "0 0 10px" }}>Your birth chart shows here once you add it. It stays on this device.</p>
              {form === "birth" && !more ? <BirthForm onDone={() => setForm(null)} /> : <button type="button" style={btn(true)} onClick={() => { setMore(false); setForm("birth"); }}>Add birth chart</button>}
            </div>
          )}

          {more ? (
            <div style={{ marginTop: 16 }}>
              <div data-testid="zodiac-clock" style={{ color: "#9fc8ff", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", fontSize: 12 }}>
                <span>{utc(sky.at)}</span>
                <span style={{ textAlign: "right" }}>{sky.observer ? `${sky.observer.label} · ${sky.observer.latitude.toFixed(2)}°, ${sky.observer.longitude.toFixed(2)}°` : "no place set"}</span>
              </div>
              {sky.houses ? (
                <div style={{ marginTop: 6, color: "#7aa6d6", fontSize: 12 }}>
                  Live houses: {sky.houses.system}{sky.houses.note ? ` — ${sky.houses.note}` : ""} · 2nd {dm(sky.houses.cusps[1])} {toSignPosition(sky.houses.cusps[1]).symbol} · 3rd {dm(sky.houses.cusps[2])} {toSignPosition(sky.houses.cusps[2]).symbol}
                </div>
              ) : null}
              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <button type="button" style={btn()} onClick={() => setForm(form === "place" ? null : "place")}>{sky.observer ? "Change place" : "Set place"}</button>
                <button type="button" style={btn()} onClick={() => setForm(form === "birth" ? null : "birth")}>{natal ? "Edit birth data" : "Add birth data"}</button>
              </div>
              {form === "place" ? <PlaceForm onDone={() => setForm(null)} /> : null}
              {form === "birth" ? <BirthForm onDone={() => setForm(null)} /> : null}
              <div style={{ marginTop: 12, color: "#5f86b3", fontSize: 11 }}>
                Real apparent positions, true local sidereal time · within 1′ of JPL Horizons · refreshes every 10 s
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
  return createPortal(card, document.body);
}
