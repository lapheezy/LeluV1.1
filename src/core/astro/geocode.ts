/**
 * Optional place lookup for the birth-data form (Open-Meteo's free geocoder: no key, returns the IANA
 * time zone too). It runs when the person presses "Find", or when someone tells her where they were born
 * and a chart needs that place (see conversation.ts). It sends only the place name, never who or when. The
 * form works without it — latitude, longitude and zone can be typed by hand. Nothing here is needed at
 * runtime for the sky itself.
 */
export interface PlaceMatch {
  label: string;
  latitude: number;
  longitude: number;
  timeZone: string;
}

export async function findPlace(
  query: string,
  fetchImpl: typeof fetch = fetch,
  count = 5,
): Promise<PlaceMatch[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=${count}&language=en&format=json`;
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Place lookup failed (${res.status}).`);
  const json = (await res.json()) as { results?: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number; timezone?: string }> };
  return (json.results ?? [])
    .filter((r) => Number.isFinite(r.latitude) && Number.isFinite(r.longitude) && r.timezone)
    .map((r) => ({
      label: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
      latitude: r.latitude,
      longitude: r.longitude,
      timeZone: r.timezone as string,
    }));
}
