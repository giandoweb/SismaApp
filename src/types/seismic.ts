export type TimeWindow = '1h' | '24h' | '7d' | '30d';

export type SortOrder = 'newest' | 'magnitude' | 'depth';

export type ActiveView = 'map' | 'list' | 'alerts' | 'stats';

export interface EarthquakeEvent {
  id: string;
  magnitude: number;
  magType: string;
  place: string;
  time: number; // epoch ms
  updated: number;
  lat: number;
  lng: number;
  depthKm: number;
  url: string;
  felt: number | null;
  tsunami: boolean;
  significance: number;
  source: 'USGS' | 'INGV';
}

export interface CountryRegion {
  code: string;
  name: string;
  regionGroup: 'Globale' | 'Europa' | 'Americhe' | 'Asia & Pacifico' | 'Medio Oriente & Africa';
  center: [number, number]; // [lat, lng]
  zoom: number;
  bounds?: [number, number, number, number]; // [minLat, minLng, maxLat, maxLng]
  keywords: string[];
}

export interface AlertRule {
  id: string;
  name: string;
  enabled: boolean;
  zoneType: 'country' | 'radius';
  countryCode?: string;
  centerLat?: number;
  centerLng?: number;
  radiusKm?: number;
  minMagnitude: number;
  soundEnabled: boolean;
  browserNotification: boolean;
  createdAt: number;
}

export interface TriggeredAlert {
  id: string;
  ruleId: string;
  ruleName: string;
  event: EarthquakeEvent;
  triggeredAt: number;
  distanceKm?: number;
}

export interface MagnitudeSeverity {
  label: string;
  color: string;
  ringColor: string;
  textClass: string;
  borderClass: string;
  bgSubtleClass: string;
}
