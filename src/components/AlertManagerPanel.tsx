import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  Crosshair,
  Plus,
  Trash2,
  Volume2,
  MapPin,
  Check,
  AlertTriangle,
} from 'lucide-react';
import { COUNTRIES, getCountryByCode } from '../data/countries';
import { AlertRule, EarthquakeEvent, TriggeredAlert } from '../types/seismic';
import { formatRelativeTimeIt, getMagnitudeSeverity } from '../services/seismicService';
import { playAlertChime, requestNotificationPermission } from '../utils/alertEngine';

interface AlertManagerPanelProps {
  rules: AlertRule[];
  triggeredAlerts: TriggeredAlert[];
  onAddRule: (rule: AlertRule) => void;
  onToggleRule: (id: string) => void;
  onDeleteRule: (id: string) => void;
  onSelectEventOnMap: (event: EarthquakeEvent) => void;
  isPickingLocation: boolean;
  pickedCoords: { lat: number; lng: number } | null;
  pickingRadiusKm: number;
  onChangePickingRadiusKm: (km: number) => void;
  onStartPickingOnMap: () => void;
  onCancelPickingOnMap: () => void;
  prefillCoords?: { lat: number; lng: number; placeName?: string } | null;
  onClearPrefill?: () => void;
}

export const AlertManagerPanel: React.FC<AlertManagerPanelProps> = ({
  rules,
  triggeredAlerts,
  onAddRule,
  onToggleRule,
  onDeleteRule,
  onSelectEventOnMap,
  pickedCoords,
  pickingRadiusKm,
  onChangePickingRadiusKm,
  onStartPickingOnMap,
  prefillCoords,
  onClearPrefill,
}) => {
  const [name, setName] = useState(
    prefillCoords?.placeName ? `Zona ${prefillCoords.placeName.slice(0, 28)}` : ''
  );
  const [zoneType, setZoneType] = useState<'country' | 'radius'>(
    prefillCoords || pickedCoords ? 'radius' : 'country'
  );
  const [countryCode, setCountryCode] = useState('IT');
  const [manualLat, setManualLat] = useState(
    prefillCoords ? prefillCoords.lat.toFixed(3) : '42.350'
  );
  const [manualLng, setManualLng] = useState(
    prefillCoords ? prefillCoords.lng.toFixed(3) : '13.400'
  );
  const [minMagnitude, setMinMagnitude] = useState(2.5);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [browserNotification, setBrowserNotification] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [testBanner, setTestBanner] = useState<string | null>(null);

  const effectiveLat = pickedCoords ? pickedCoords.lat : Number(manualLat);
  const effectiveLng = pickedCoords ? pickedCoords.lng : Number(manualLng);

  const handleEnableBrowserNotif = async () => {
    const next = !browserNotification;
    if (next) {
      const perm = await requestNotificationPermission();
      setNotifStatus(perm);
      setBrowserNotification(perm === 'granted');
    } else {
      setBrowserNotification(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const country = getCountryByCode(countryCode);
    const trimmedName =
      name.trim() ||
      (zoneType === 'country'
        ? `Allerta ${country.name}`
        : `Zona ${effectiveLat.toFixed(1)}°, ${effectiveLng.toFixed(1)}°`);

    const rule: AlertRule = {
      id: `rule_${Date.now()}`,
      name: trimmedName,
      enabled: true,
      zoneType,
      countryCode: zoneType === 'country' ? countryCode : undefined,
      centerLat: zoneType === 'radius' && Number.isFinite(effectiveLat) ? effectiveLat : undefined,
      centerLng: zoneType === 'radius' && Number.isFinite(effectiveLng) ? effectiveLng : undefined,
      radiusKm: zoneType === 'radius' ? pickingRadiusKm : undefined,
      minMagnitude,
      soundEnabled,
      browserNotification,
      createdAt: Date.now(),
    };

    onAddRule(rule);
    setName('');
    onClearPrefill?.();
  };

  const handleTestAlert = (rule: AlertRule) => {
    if (rule.soundEnabled) {
      playAlertChime(rule.minMagnitude >= 5);
    }
    setTestBanner(`Test allerta "${rule.name}" (M ≥ ${rule.minMagnitude.toFixed(1)}) eseguito`);
    setTimeout(() => setTestBanner(null), 3500);
  };

  return (
    <div className="flex-1 overflow-y-auto observatory-scroll p-4 sm:p-6">
      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Create Alert Form */}
        <section className="lg:col-span-5 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B0F17] p-5">
          <div className="mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Nuova regola di allerta
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Ricevi avvisi quando si verifica un sisma sopra la soglia scelta nella zona configurata.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nome allerta
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Es. Centro Italia o Area Tokyo"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
              />
            </div>

            {/* Zone Type Segmented Toggle */}
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tipo di zona
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setZoneType('country')}
                  className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    zoneType === 'country'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Nazione / Regione
                </button>
                <button
                  type="button"
                  onClick={() => setZoneType('radius')}
                  className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    zoneType === 'radius'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Raggio su mappa
                </button>
              </div>
            </div>

            {zoneType === 'country' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Nazione monitorata
                </label>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex flex-col gap-3 p-3 rounded-lg bg-slate-50 dark:bg-[#07090E] border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Centro geofence
                  </span>
                  <button
                    type="button"
                    onClick={onStartPickingOnMap}
                    className="px-2.5 py-1.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Scegli su mappa</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Latitudine</label>
                    <input
                      type="number"
                      step="0.001"
                      value={pickedCoords ? pickedCoords.lat : manualLat}
                      onChange={(e) => setManualLat(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Longitudine</label>
                    <input
                      type="number"
                      step="0.001"
                      value={pickedCoords ? pickedCoords.lng : manualLng}
                      onChange={(e) => setManualLng(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Raggio di copertura</span>
                    <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-400">
                      {pickingRadiusKm} km
                    </span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={1500}
                    step={50}
                    value={pickingRadiusKm}
                    onChange={(e) => onChangePickingRadiusKm(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                  />
                </div>
              </div>
            )}

            {/* Minimum Magnitude */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Magnitudo minima (da M in su)
                </span>
                <span className="font-mono font-bold text-sm text-cyan-600 dark:text-cyan-400">
                  M ≥ {minMagnitude.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={1.0}
                max={7.5}
                step={0.5}
                value={minMagnitude}
                onChange={(e) => setMinMagnitude(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500 mb-2"
              />
              <div className="flex flex-wrap gap-1.5">
                {[2.0, 3.0, 4.0, 5.0, 6.0].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMinMagnitude(m)}
                    className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors ${
                      minMagnitude === m
                        ? 'bg-cyan-500/15 border-cyan-500 text-cyan-700 dark:text-cyan-300 font-semibold'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {m.toFixed(1)}+
                  </button>
                ))}
              </div>
            </div>

            {/* Notification Options */}
            <div className="flex flex-col gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="flex items-center justify-between cursor-pointer py-1">
                <span className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>Segnale acustico in app</span>
                </span>
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => setSoundEnabled(e.target.checked)}
                  className="accent-cyan-500 w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer py-1">
                <span className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <Bell className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    Notifiche push browser{' '}
                    {notifStatus === 'denied' && (
                      <span className="text-red-500">(bloccate dal browser)</span>
                    )}
                  </span>
                </span>
                <input
                  type="checkbox"
                  checked={browserNotification}
                  onChange={handleEnableBrowserNotif}
                  disabled={notifStatus === 'unsupported' || notifStatus === 'denied'}
                  className="accent-cyan-500 w-4 h-4"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Attiva regola di allerta</span>
            </button>
          </form>
        </section>

        {/* Right Column: Active Rules & Triggered History */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          {testBanner && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 text-xs font-medium">
              <Check className="w-4 h-4 shrink-0" />
              <span>{testBanner}</span>
            </div>
          )}

          {/* Configured Rules */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B0F17] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Regole configurate
              </h3>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {rules.filter((r) => r.enabled).length} attive / {rules.length} totali
              </span>
            </div>

            {rules.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Nessuna regola configurata. Crea una regola a sinistra per monitorare una zona o nazione.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {rules.map((rule) => {
                  const zoneLabel =
                    rule.zoneType === 'country'
                      ? getCountryByCode(rule.countryCode || 'WORLD').name
                      : `Raggio ${rule.radiusKm} km (${rule.centerLat?.toFixed(2)}°, ${rule.centerLng?.toFixed(2)}°)`;

                  return (
                    <div
                      key={rule.id}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm font-semibold truncate ${
                              rule.enabled
                                ? 'text-slate-900 dark:text-slate-100'
                                : 'text-slate-400 dark:text-slate-500 line-through'
                            }`}
                          >
                            {rule.name}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="font-mono text-cyan-600 dark:text-cyan-400 font-medium">
                            M ≥ {rule.minMagnitude.toFixed(1)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{zoneLabel}</span>
                          {rule.soundEnabled && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Audio attivo</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTestAlert(rule)}
                          className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                        >
                          Testa
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleRule(rule.id)}
                          className={`p-1.5 rounded-md border transition-colors ${
                            rule.enabled
                              ? 'border-cyan-500/40 text-cyan-600 dark:text-cyan-400 bg-cyan-500/10'
                              : 'border-slate-200 dark:border-slate-800 text-slate-400'
                          }`}
                          title={rule.enabled ? 'Disattiva regola' : 'Attiva regola'}
                          aria-label={rule.enabled ? 'Disattiva regola' : 'Attiva regola'}
                        >
                          {rule.enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRule(rule.id)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                          title="Elimina regola"
                          aria-label="Elimina regola"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Matched / Triggered Events */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B0F17] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Sismi rilevati dalle tue allerte
                </h3>
              </div>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {triggeredAlerts.length} corrispondenze
              </span>
            </div>

            {triggeredAlerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Nessun terremoto nella finestra temporale attuale supera le soglie delle regole attive.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[340px] overflow-y-auto observatory-scroll">
                {triggeredAlerts.slice(0, 40).map((alert) => {
                  const sev = getMagnitudeSeverity(alert.event.magnitude);
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => onSelectEventOnMap(alert.event)}
                      className="w-full text-left px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 font-medium mb-0.5">
                          <span>{alert.ruleName}</span>
                          {typeof alert.distanceKm === 'number' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{alert.distanceKm} km dal centro</span>
                            </>
                          )}
                        </div>
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {alert.event.place}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Prof. {alert.event.depthKm} km · {formatRelativeTimeIt(alert.event.time)}
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className="font-mono text-base font-bold"
                          style={{ color: sev.color }}
                        >
                          M {alert.event.magnitude.toFixed(1)}
                        </span>
                        <MapPin className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
