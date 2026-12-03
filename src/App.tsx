import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Globe,
  Moon,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';
import { COUNTRIES, getCountryByCode } from './data/countries';
import {
  fetchEarthquakes,
  formatRelativeTimeIt,
  matchesCountry,
} from './services/seismicService';
import {
  ActiveView,
  AlertRule,
  EarthquakeEvent,
  SortOrder,
  TimeWindow,
} from './types/seismic';
import {
  evaluateAlerts,
  loadAlertRules,
  playAlertChime,
  saveAlertRules,
  sendBrowserNotification,
} from './utils/alertEngine';
import { SeismicMap } from './components/SeismicMap';
import { EarthquakeList } from './components/EarthquakeList';
import { EventInspector } from './components/EventInspector';
import { TimelineReplayBar } from './components/TimelineReplayBar';
import { AlertManagerPanel } from './components/AlertManagerPanel';
import { StatsPanel } from './components/StatsPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const MAGNITUDE_STEPS = [0, 1, 2, 3, 4, 5, 6];
const TIME_WINDOWS: Array<{ value: TimeWindow; label: string }> = [
  { value: '1h', label: '1 ora' },
  { value: '24h', label: '24 ore' },
  { value: '7d', label: '7 giorni' },
  { value: '30d', label: '30 giorni' },
];

export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [activeView, setActiveView] = useState<ActiveView>('map');

  // Filter states
  const [countryCode, setCountryCode] = useState<string>('WORLD');
  const [minMagnitude, setMinMagnitude] = useState<number>(2.0);
  const [timeWindow, setTimeWindow] = useState<TimeWindow>('24h');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Seismic data states
  const [allEvents, setAllEvents] = useState<EarthquakeEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<EarthquakeEvent | null>(null);

  // Map animation & timeline replay states
  const [animateWaves, setAnimateWaves] = useState<boolean>(true);
  const [replayActive, setReplayActive] = useState<boolean>(false);
  const [replayPlaying, setReplayPlaying] = useState<boolean>(false);
  const [replayProgress, setReplayProgress] = useState<number>(1);
  const [replaySpeed, setReplaySpeed] = useState<1 | 5 | 10>(5);

  // Alerts states
  const [alertRules, setAlertRules] = useState<AlertRule[]>(() => loadAlertRules());
  const [dismissedBannerId, setDismissedBannerId] = useState<string | null>(null);
  const [isPickingLocation, setIsPickingLocation] = useState<boolean>(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [pickingRadiusKm, setPickingRadiusKm] = useState<number>(250);
  const [alertPrefill, setAlertPrefill] = useState<{
    lat: number;
    lng: number;
    placeName?: string;
  } | null>(null);

  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const initialLoadDoneRef = useRef<boolean>(false);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Persist alert rules
  useEffect(() => {
    saveAlertRules(alertRules);
  }, [alertRules]);

  const selectedCountry = useMemo(() => getCountryByCode(countryCode), [countryCode]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const includeIngv = countryCode === 'WORLD' || countryCode === 'IT';
      const data = await fetchEarthquakes(timeWindow, minMagnitude, includeIngv);
      setAllEvents(data);
      setLastUpdated(Date.now());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossibile recuperare i dati sismici al momento.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [timeWindow, minMagnitude, countryCode]);

  // Fetch on mount & parameter change + poll every 60s
  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 60000);
    return () => clearInterval(interval);
  }, [loadData]);

  // Filtered & sorted events
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allEvents.filter((ev) => {
      if (ev.magnitude < minMagnitude) return false;
      if (!matchesCountry(ev, selectedCountry)) return false;
      if (q && !ev.place.toLowerCase().includes(q)) return false;
      return true;
    });

    if (sortOrder === 'magnitude') {
      return [...list].sort((a, b) => b.magnitude - a.magnitude || b.time - a.time);
    }
    if (sortOrder === 'depth') {
      return [...list].sort((a, b) => a.depthKm - b.depthKm);
    }
    return [...list].sort((a, b) => b.time - a.time);
  }, [allEvents, minMagnitude, selectedCountry, searchQuery, sortOrder]);

  // Evaluate alerts against all fetched events
  const triggeredAlerts = useMemo(
    () => evaluateAlerts(alertRules, allEvents),
    [alertRules, allEvents]
  );

  // Trigger sound / browser notifications only for genuinely NEW incoming events after first load
  useEffect(() => {
    if (allEvents.length === 0) return;

    if (!initialLoadDoneRef.current) {
      for (const a of triggeredAlerts) {
        seenAlertIdsRef.current.add(a.id);
      }
      initialLoadDoneRef.current = true;
      return;
    }

    const newlyTriggered = triggeredAlerts.filter((a) => !seenAlertIdsRef.current.has(a.id));
    if (newlyTriggered.length > 0) {
      for (const a of newlyTriggered) {
        seenAlertIdsRef.current.add(a.id);
      }
      const latest = newlyTriggered[0];
      const rule = alertRules.find((r) => r.id === latest.ruleId);
      if (rule?.soundEnabled) {
        playAlertChime(latest.event.magnitude >= 5.0);
      }
      if (rule?.browserNotification) {
        sendBrowserNotification(
          `Allerta Sisma: M ${latest.event.magnitude.toFixed(1)}`,
          `${latest.event.place} (${latest.ruleName})`
        );
      }
    }
  }, [triggeredAlerts, allEvents.length, alertRules]);

  // Latest high-priority recent triggered alert (within last 6 hours) for subtle notification banner
  const recentAlertBanner = useMemo(() => {
    const sixHoursAgo = Date.now() - 6 * 3600 * 1000;
    const match = triggeredAlerts.find((a) => a.event.time >= sixHoursAgo);
    if (!match || match.id === dismissedBannerId) return null;
    return match;
  }, [triggeredAlerts, dismissedBannerId]);

  // Chronological Replay math
  const replayBounds = useMemo(() => {
    if (filteredEvents.length === 0) {
      const now = Date.now();
      return { minTime: now - 3600000, maxTime: now };
    }
    let minT = Infinity;
    let maxT = -Infinity;
    for (const ev of filteredEvents) {
      if (ev.time < minT) minT = ev.time;
      if (ev.time > maxT) maxT = ev.time;
    }
    return {
      minTime: minT,
      maxTime: Math.max(minT + 60000, maxT),
    };
  }, [filteredEvents]);

  const replayCursorMs = useMemo(() => {
    if (!replayActive) return null;
    return (
      replayBounds.minTime +
      (replayBounds.maxTime - replayBounds.minTime) * replayProgress
    );
  }, [replayActive, replayBounds, replayProgress]);

  const replayRevealedCount = useMemo(() => {
    if (!replayActive || replayCursorMs === null) return filteredEvents.length;
    return filteredEvents.filter((e) => e.time <= replayCursorMs).length;
  }, [replayActive, replayCursorMs, filteredEvents]);

  // Replay animation loop
  useEffect(() => {
    if (!replayPlaying) return;
    let rafId = 0;
    let lastTick = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTick) / 1000);
      lastTick = now;
      setReplayProgress((prev) => {
        const next = prev + dt * 0.035 * replaySpeed;
        if (next >= 1) {
          setReplayPlaying(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [replayPlaying, replaySpeed]);

  const handleToggleReplayPlay = () => {
    if (!replayActive) {
      setReplayActive(true);
      setReplayProgress(0);
      setReplayPlaying(true);
    } else if (replayProgress >= 1) {
      setReplayProgress(0);
      setReplayPlaying(true);
    } else {
      setReplayPlaying((p) => !p);
    }
  };

  const handleResetReplay = () => {
    setReplayPlaying(false);
    setReplayActive(false);
    setReplayProgress(1);
  };

  const handleScrubReplay = (val: number) => {
    setReplayActive(true);
    setReplayPlaying(false);
    setReplayProgress(val);
  };

  // Alert handlers
  const handleAddRule = (rule: AlertRule) => {
    setAlertRules((prev) => [rule, ...prev]);
    setPickedCoords(null);
    setIsPickingLocation(false);
  };

  const handleToggleRule = (id: string) => {
    setAlertRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const handleDeleteRule = (id: string) => {
    setAlertRules((prev) => prev.filter((r) => r.id !== id));
  };

  const handleStartPickingOnMap = () => {
    setIsPickingLocation(true);
    setActiveView('map');
  };

  const handlePickLocation = useCallback((lat: number, lng: number) => {
    setPickedCoords({ lat, lng });
    setIsPickingLocation(false);
    setActiveView('alerts');
  }, []);

  const handleCreateAlertFromEvent = (ev: EarthquakeEvent) => {
    setAlertPrefill({ lat: ev.lat, lng: ev.lng, placeName: ev.place });
    setPickedCoords({ lat: ev.lat, lng: ev.lng });
    setActiveView('alerts');
  };

  const handleSelectEventAndShowMap = (ev: EarthquakeEvent) => {
    setSelectedEvent(ev);
    setActiveView('map');
  };

  // Group countries for clean <optgroup> selector
  const groupedCountries = useMemo(() => {
    const groups: Record<string, typeof COUNTRIES> = {};
    for (const c of COUNTRIES) {
      if (c.code === 'WORLD') continue;
      if (!groups[c.regionGroup]) groups[c.regionGroup] = [];
      groups[c.regionGroup].push(c);
    }
    return groups;
  }, []);

  // Quick KPI metrics
  const maxMagInView = useMemo(() => {
    if (filteredEvents.length === 0) return null;
    return Math.max(...filteredEvents.map((e) => e.magnitude));
  }, [filteredEvents]);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#07090E] dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] flex items-center justify-between gap-8 shrink-0 z-50">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => setActiveView('map')}
          className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          Sisma
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav
          aria-label="Navigazione principale"
          className="flex items-center gap-4 sm:gap-6 text-xs sm:text-sm font-medium overflow-x-auto"
        >
          {(
            [
              { id: 'map', label: 'Mappa Live' },
              { id: 'list', label: 'Elenco Eventi' },
              { id: 'alerts', label: 'Allerte' },
              { id: 'stats', label: 'Statistiche' },
            ] as const
          ).map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setIsPickingLocation(false);
                  setActiveView(tab.id);
                }}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-cyan-500 text-slate-900 dark:text-white font-semibold'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              setIsPickingLocation(false);
              setActiveView('alerts');
            }}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            Nuovo Alert
          </button>
        </div>
      </header>

      {/* Workspace Control Bar (Filters: Country, Magnitude >= X, Time Window, Refresh, Theme) */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#090D14] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          {/* Country / Region Selector */}
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-cyan-500 shrink-0" />
            <select
              aria-label="Seleziona nazione o copertura mondiale"
              value={countryCode}
              onChange={(e) => {
                setCountryCode(e.target.value);
                setSelectedEvent(null);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
            >
              <option value="WORLD">Tutto il mondo</option>
              {Object.entries(groupedCountries).map(([group, items]) => (
                <optgroup key={group} label={group}>
                  {items.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* Magnitude Filter (from M upwards) */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Magnitudo:
            </span>

            <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              {MAGNITUDE_STEPS.map((step) => {
                const active = minMagnitude === step;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setMinMagnitude(step)}
                    className={`px-2 py-1 text-[11px] font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-cyan-600 dark:text-cyan-400 font-bold shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {step === 0 ? 'Tutti' : `${step}+`}
                  </button>
                );
              })}
            </div>

            <div className="hidden xl:flex items-center gap-2 pl-1">
              <input
                type="range"
                min={0}
                max={7}
                step={0.5}
                value={minMagnitude}
                onChange={(e) => setMinMagnitude(Number(e.target.value))}
                aria-label="Soglia minima magnitudo"
                className="w-24 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
              />
              <span className="text-xs font-mono font-semibold text-cyan-600 dark:text-cyan-400 min-w-[54px]">
                M ≥ {minMagnitude.toFixed(1)}
              </span>
            </div>
          </div>

          {/* Time Window Selector */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {TIME_WINDOWS.map((tw) => {
              const active = timeWindow === tw.value;
              return (
                <button
                  key={tw.value}
                  type="button"
                  onClick={() => setTimeWindow(tw.value)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tw.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Workspace Readout & Utilities */}
        <div className="flex items-center gap-3 ml-auto">
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
            <span>{filteredEvents.length} sismi</span>
            {maxMagInView !== null && (
              <>
                <span aria-hidden="true">·</span>
                <span>Max M {maxMagInView.toFixed(1)}</span>
              </>
            )}
            {lastUpdated && (
              <>
                <span aria-hidden="true">·</span>
                <span>Agg. {formatRelativeTimeIt(lastUpdated)}</span>
              </>
            )}
          </div>

          <PWAInstallButton />

          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            title="Aggiorna dati sismici"
            aria-label="Aggiorna dati sismici"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title={isDark ? 'Passa a tema chiaro' : 'Passa a tema scuro'}
            aria-label={isDark ? 'Passa a tema chiaro' : 'Passa a tema scuro'}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Active Triggered Alert Notification Strip */}
      {recentAlertBanner && (
        <div className="px-4 sm:px-6 py-2 bg-amber-500/12 border-b border-amber-500/30 flex items-center justify-between gap-3 text-xs shrink-0">
          <button
            type="button"
            onClick={() => handleSelectEventAndShowMap(recentAlertBanner.event)}
            className="flex items-center gap-2 text-left text-amber-800 dark:text-amber-300 hover:underline min-w-0"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
            <span className="font-semibold whitespace-nowrap">
              {recentAlertBanner.ruleName}:
            </span>
            <span className="font-mono font-bold whitespace-nowrap">
              M {recentAlertBanner.event.magnitude.toFixed(1)}
            </span>
            <span className="truncate">{recentAlertBanner.event.place}</span>
            <span className="text-amber-700/80 dark:text-amber-400/80 whitespace-nowrap">
              · {formatRelativeTimeIt(recentAlertBanner.event.time)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setDismissedBannerId(recentAlertBanner.id)}
            className="p-1 rounded text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 shrink-0"
            aria-label="Chiudi avviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Workspace Stage */}
      <main className="flex-1 flex min-h-0 overflow-hidden">
        {activeView === 'map' && (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
            {/* Left Live Feed Column (hidden on small mobile when map is primary, accessible via Elenco tab) */}
            <aside className="hidden lg:flex w-[340px] xl:w-[370px] border-r border-slate-200 dark:border-slate-800 flex-col shrink-0 min-h-0">
              <EarthquakeList
                events={filteredEvents}
                selectedEventId={selectedEvent?.id || null}
                onSelectEvent={(ev) => setSelectedEvent(ev)}
                sortOrder={sortOrder}
                onChangeSortOrder={setSortOrder}
                searchQuery={searchQuery}
                onChangeSearchQuery={setSearchQuery}
                isLoading={isLoading}
                error={error}
                onRetry={loadData}
                variant="sidebar"
              />
            </aside>

            {/* Center Map Stage */}
            <div className="flex-1 relative min-h-[420px] h-full isolate z-0">
              <SeismicMap
                events={filteredEvents}
                selectedEvent={selectedEvent}
                onSelectEvent={(ev) => setSelectedEvent(ev)}
                selectedCountry={selectedCountry}
                isDark={isDark}
                alertRules={alertRules}
                isPickingLocation={isPickingLocation}
                pickedCoords={pickedCoords}
                pickingRadiusKm={pickingRadiusKm}
                onPickLocation={handlePickLocation}
                replayActive={replayActive}
                replayCursorMs={replayCursorMs}
                animateWaves={animateWaves}
                onToggleAnimateWaves={() => setAnimateWaves((a) => !a)}
              />

              {!isPickingLocation && (
                <TimelineReplayBar
                  isActive={replayActive}
                  isPlaying={replayPlaying}
                  progress={replayProgress}
                  speed={replaySpeed}
                  currentTimestamp={replayCursorMs}
                  revealedCount={replayRevealedCount}
                  totalCount={filteredEvents.length}
                  onTogglePlay={handleToggleReplayPlay}
                  onReset={handleResetReplay}
                  onScrub={handleScrubReplay}
                  onChangeSpeed={setReplaySpeed}
                />
              )}
            </div>

            {/* Right Event Detail Inspector (appears when a quake is selected) */}
            {selectedEvent && !isPickingLocation && (
              <EventInspector
                event={selectedEvent}
                onClose={() => setSelectedEvent(null)}
                onCreateAlertFromEvent={handleCreateAlertFromEvent}
              />
            )}
          </div>
        )}

        {activeView === 'list' && (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
            <div className="flex-1 min-h-0">
              <EarthquakeList
                events={filteredEvents}
                selectedEventId={selectedEvent?.id || null}
                onSelectEvent={handleSelectEventAndShowMap}
                sortOrder={sortOrder}
                onChangeSortOrder={setSortOrder}
                searchQuery={searchQuery}
                onChangeSearchQuery={setSearchQuery}
                isLoading={isLoading}
                error={error}
                onRetry={loadData}
                variant="full"
              />
            </div>
          </div>
        )}

        {activeView === 'alerts' && (
          <AlertManagerPanel
            rules={alertRules}
            triggeredAlerts={triggeredAlerts}
            onAddRule={handleAddRule}
            onToggleRule={handleToggleRule}
            onDeleteRule={handleDeleteRule}
            onSelectEventOnMap={handleSelectEventAndShowMap}
            isPickingLocation={isPickingLocation}
            pickedCoords={pickedCoords}
            pickingRadiusKm={pickingRadiusKm}
            onChangePickingRadiusKm={setPickingRadiusKm}
            onStartPickingOnMap={handleStartPickingOnMap}
            onCancelPickingOnMap={() => setIsPickingLocation(false)}
            prefillCoords={alertPrefill}
            onClearPrefill={() => setAlertPrefill(null)}
          />
        )}

        {activeView === 'stats' && (
          <StatsPanel
            events={filteredEvents}
            selectedCountry={selectedCountry}
            minMagnitude={minMagnitude}
            onSelectEventOnMap={handleSelectEventAndShowMap}
          />
        )}
      </main>
      <OfflineIndicator />
    </div>
  );
}
