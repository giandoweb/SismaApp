import { CountryRegion, EarthquakeEvent, MagnitudeSeverity, TimeWindow } from '../types/seismic';

interface UsgsFeature {
  id: string;
  properties: {
    mag: number | null;
    place: string | null;
    time: number;
    updated: number;
    url: string;
    felt: number | null;
    tsunami: number;
    sig: number;
    magType: string | null;
  };
  geometry: {
    coordinates: [number, number, number];
  };
}

interface UsgsResponse {
  features: UsgsFeature[];
}

function getUsgsUrls(window: TimeWindow, minMagnitude: number): string[] {
  if (window === '1h') {
    return ['https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_hour.geojson'];
  }
  if (window === '24h') {
    return ['https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson'];
  }
  if (window === '7d') {
    if (minMagnitude >= 4.5) {
      return ['https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson'];
    }
    return ['https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson'];
  }
  // 30d: 2.5_month covers all M2.5+ for 30 days; merge all_week if user looks below 2.5
  if (minMagnitude < 2.5) {
    return [
      'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson',
      'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson',
    ];
  }
  return ['https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson'];
}

function mapUsgsFeature(f: UsgsFeature): EarthquakeEvent | null {
  if (f.properties.mag === null || f.properties.mag === undefined) return null;
  const [lng, lat, depth] = f.geometry.coordinates;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    id: `usgs_${f.id}`,
    magnitude: Number(f.properties.mag.toFixed(1)),
    magType: f.properties.magType || 'ML',
    place: f.properties.place || 'Area oceanica / remota',
    time: f.properties.time,
    updated: f.properties.updated || f.properties.time,
    lat,
    lng,
    depthKm: Number.isFinite(depth) ? Math.max(0, Number(depth.toFixed(1))) : 10,
    url: f.properties.url || 'https://earthquake.usgs.gov/',
    felt: f.properties.felt,
    tsunami: f.properties.tsunami === 1,
    significance: f.properties.sig || 0,
    source: 'USGS',
  };
}

async function fetchIngvSupplement(window: TimeWindow): Promise<EarthquakeEvent[]> {
  try {
    const now = Date.now();
    const msMap: Record<TimeWindow, number> = {
      '1h': 3600 * 1000,
      '24h': 24 * 3600 * 1000,
      '7d': 7 * 24 * 3600 * 1000,
      '30d': 30 * 24 * 3600 * 1000,
    };
    const startIso = new Date(now - msMap[window]).toISOString().slice(0, 19);
    const minMag = window === '30d' ? '2.0' : '1.0';
    const url = `https://webservices.ingv.it/fdsnws/event/1/query?format=geojson&starttime=${startIso}&minmag=${minMag}&limit=160&orderby=time`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3800);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      features?: Array<{
        id?: string | number;
        properties?: {
          eventId?: number;
          mag?: number;
          magType?: string;
          place?: string;
          time?: string;
        };
        geometry?: {
          coordinates?: [number, number, number];
        };
      }>;
    };
    if (!Array.isArray(data.features)) return [];

    const events: EarthquakeEvent[] = [];
    for (const f of data.features) {
      const mag = f.properties?.mag;
      const coords = f.geometry?.coordinates;
      const timeStr = f.properties?.time;
      if (typeof mag !== 'number' || !coords || !timeStr) continue;
      const timeMs = Date.parse(timeStr.endsWith('Z') ? timeStr : `${timeStr}Z`);
      if (!Number.isFinite(timeMs)) continue;
      const eventId = f.properties?.eventId ?? f.id ?? `${timeMs}_${coords[0]}`;
      events.push({
        id: `ingv_${eventId}`,
        magnitude: Number(mag.toFixed(1)),
        magType: f.properties?.magType || 'ML',
        place: f.properties?.place ? `${f.properties.place} (Italia)` : 'Italia',
        time: timeMs,
        updated: timeMs,
        lat: coords[1],
        lng: coords[0],
        depthKm: Number.isFinite(coords[2]) ? Math.max(0, Number((coords[2] / 1000).toFixed(1))) : 10,
        url: `https://terremoti.ingv.it/event/${eventId}`,
        felt: null,
        tsunami: false,
        significance: Math.round(mag * 100),
        source: 'INGV',
      });
    }
    return events;
  } catch {
    return [];
  }
}

export async function fetchEarthquakes(
  window: TimeWindow,
  minMagnitude: number,
  includeIngv: boolean
): Promise<EarthquakeEvent[]> {
  const urls = getUsgsUrls(window, minMagnitude);
  const usgsRequests = urls.map(async (u) => {
    const res = await fetch(u);
    if (!res.ok) {
      throw new Error(`Errore feed sismico (${res.status})`);
    }
    return (await res.json()) as UsgsResponse;
  });

  const [usgsPayloads, ingvEvents] = await Promise.all([
    Promise.all(usgsRequests),
    includeIngv ? fetchIngvSupplement(window) : Promise.resolve([]),
  ]);

  const byId = new Map<string, EarthquakeEvent>();
  for (const payload of usgsPayloads) {
    for (const f of payload.features || []) {
      const mapped = mapUsgsFeature(f);
      if (mapped) {
        byId.set(mapped.id, mapped);
      }
    }
  }

  const usgsList = Array.from(byId.values());

  // Deduplicate INGV events that already exist in USGS (within 25km and 20s)
  for (const ingv of ingvEvents) {
    const duplicate = usgsList.some(
      (u) =>
        Math.abs(u.time - ingv.time) < 20000 &&
        haversineDistanceKm(u.lat, u.lng, ingv.lat, ingv.lng) < 25
    );
    if (!duplicate) {
      byId.set(ingv.id, ingv);
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.time - a.time);
}

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function matchesCountry(event: EarthquakeEvent, country: CountryRegion): boolean {
  if (country.code === 'WORLD') return true;
  if (country.bounds) {
    const [minLat, minLng, maxLat, maxLng] = country.bounds;
    const inLat = event.lat >= minLat && event.lat <= maxLat;
    // Handle antimeridian wrap (e.g., Fiji/Tonga or US Aleutians)
    const inLng =
      minLng <= maxLng
        ? event.lng >= minLng && event.lng <= maxLng
        : event.lng >= minLng || event.lng <= maxLng;
    if (inLat && inLng) return true;
  }
  const lowerPlace = event.place.toLowerCase();
  return country.keywords.some((kw) => lowerPlace.includes(kw));
}

export function getMagnitudeSeverity(mag: number): MagnitudeSeverity {
  if (mag >= 6.0) {
    return {
      label: 'Estremo',
      color: '#EF4444',
      ringColor: 'rgba(239, 68, 68, 0.65)',
      textClass: 'text-red-500 dark:text-red-400',
      borderClass: 'border-red-500/40',
      bgSubtleClass: 'bg-red-500/12',
    };
  }
  if (mag >= 4.5) {
    return {
      label: 'Forte',
      color: '#F97316',
      ringColor: 'rgba(249, 115, 22, 0.6)',
      textClass: 'text-orange-500 dark:text-orange-400',
      borderClass: 'border-orange-500/40',
      bgSubtleClass: 'bg-orange-500/12',
    };
  }
  if (mag >= 3.0) {
    return {
      label: 'Moderato',
      color: '#F59E0B',
      ringColor: 'rgba(245, 158, 11, 0.55)',
      textClass: 'text-amber-600 dark:text-amber-400',
      borderClass: 'border-amber-500/40',
      bgSubtleClass: 'bg-amber-500/12',
    };
  }
  if (mag >= 2.0) {
    return {
      label: 'Leggero',
      color: '#06B6D4',
      ringColor: 'rgba(6, 182, 212, 0.55)',
      textClass: 'text-cyan-600 dark:text-cyan-400',
      borderClass: 'border-cyan-500/40',
      bgSubtleClass: 'bg-cyan-500/12',
    };
  }
  return {
    label: 'Micro',
    color: '#64748B',
    ringColor: 'rgba(100, 116, 139, 0.45)',
    textClass: 'text-slate-600 dark:text-slate-400',
    borderClass: 'border-slate-500/30',
    bgSubtleClass: 'bg-slate-500/10',
  };
}

export function formatRelativeTimeIt(epochMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - epochMs) / 1000));
  if (diffSec < 60) return 'Adesso';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min fa`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h fa`;
  const days = Math.floor(hours / 24);
  return `${days} g fa`;
}

export function formatLocalDateTimeIt(epochMs: number): string {
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(epochMs));
}

export function formatUtcDateTime(epochMs: number): string {
  const d = new Date(epochMs);
  return `${d.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}
