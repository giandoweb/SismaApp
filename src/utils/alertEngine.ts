import { getCountryByCode } from '../data/countries';
import { haversineDistanceKm, matchesCountry } from '../services/seismicService';
import { AlertRule, EarthquakeEvent, TriggeredAlert } from '../types/seismic';

const RULES_STORAGE_KEY = 'sisma_alert_rules_v1';

export function loadAlertRules(): AlertRule[] {
  try {
    const raw = localStorage.getItem(RULES_STORAGE_KEY);
    if (!raw) {
      // Seed one sensible default inactive/helpful starter or empty? Let's provide 2 realistic ready-to-use rules (one active for Italy M2.5+, one active Global M5.5+) so the user immediately sees how alerts evaluate real quakes!
      const defaults: AlertRule[] = [
        {
          id: 'rule_italia_default',
          name: 'Monitoraggio Italia',
          enabled: true,
          zoneType: 'country',
          countryCode: 'IT',
          minMagnitude: 2.0,
          soundEnabled: true,
          browserNotification: false,
          createdAt: Date.now(),
        },
        {
          id: 'rule_global_major',
          name: 'Sismi Forti Globali',
          enabled: true,
          zoneType: 'country',
          countryCode: 'WORLD',
          minMagnitude: 5.5,
          soundEnabled: true,
          browserNotification: false,
          createdAt: Date.now(),
        },
      ];
      localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAlertRules(rules: AlertRule[]): void {
  try {
    localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // ignore quota errors
  }
}

export function evaluateAlerts(
  rules: AlertRule[],
  events: EarthquakeEvent[]
): TriggeredAlert[] {
  const triggered: TriggeredAlert[] = [];

  for (const rule of rules) {
    if (!rule.enabled) continue;

    for (const event of events) {
      if (event.magnitude < rule.minMagnitude) continue;

      if (rule.zoneType === 'country') {
        const country = getCountryByCode(rule.countryCode || 'WORLD');
        if (matchesCountry(event, country)) {
          triggered.push({
            id: `${rule.id}__${event.id}`,
            ruleId: rule.id,
            ruleName: rule.name,
            event,
            triggeredAt: event.time,
          });
        }
      } else if (
        rule.zoneType === 'radius' &&
        typeof rule.centerLat === 'number' &&
        typeof rule.centerLng === 'number' &&
        typeof rule.radiusKm === 'number'
      ) {
        const dist = haversineDistanceKm(rule.centerLat, rule.centerLng, event.lat, event.lng);
        if (dist <= rule.radiusKm) {
          triggered.push({
            id: `${rule.id}__${event.id}`,
            ruleId: rule.id,
            ruleName: rule.name,
            event,
            triggeredAt: event.time,
            distanceKm: Math.round(dist),
          });
        }
      }
    }
  }

  return triggered.sort((a, b) => b.event.time - a.event.time);
}

export function playAlertChime(highSeverity = false): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const freqs = highSeverity ? [587.33, 880, 587.33] : [523.25, 659.25];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.24);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.26);
    });
  } catch {
    // ignore audio autoplay block
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function sendBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // ignore
    }
  }
}
