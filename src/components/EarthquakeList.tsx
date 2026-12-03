import React from 'react';
import { ArrowUpDown, Search } from 'lucide-react';
import { EarthquakeEvent, SortOrder } from '../types/seismic';
import { formatRelativeTimeIt, getMagnitudeSeverity } from '../services/seismicService';

interface EarthquakeListProps {
  events: EarthquakeEvent[];
  selectedEventId: string | null;
  onSelectEvent: (event: EarthquakeEvent) => void;
  sortOrder: SortOrder;
  onChangeSortOrder: (sort: SortOrder) => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  variant?: 'sidebar' | 'full';
}

export const EarthquakeList: React.FC<EarthquakeListProps> = ({
  events,
  selectedEventId,
  onSelectEvent,
  sortOrder,
  onChangeSortOrder,
  searchQuery,
  onChangeSearchQuery,
  isLoading,
  error,
  onRetry,
  variant = 'sidebar',
}) => {
  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0B0F17] overflow-hidden">
      {/* Search and Sort Bar */}
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-2.5 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder="Cerca località o regione..."
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#07090E] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {events.length} {events.length === 1 ? 'evento' : 'eventi'}
          </span>

          <div className="flex items-center gap-1">
            <ArrowUpDown className="w-3 h-3 text-slate-400" />
            <button
              type="button"
              onClick={() => onChangeSortOrder('newest')}
              className={`px-2 py-1 text-[11px] rounded transition-colors whitespace-nowrap ${
                sortOrder === 'newest'
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Recenti
            </button>
            <button
              type="button"
              onClick={() => onChangeSortOrder('magnitude')}
              className={`px-2 py-1 text-[11px] rounded transition-colors whitespace-nowrap ${
                sortOrder === 'magnitude'
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Magnitudo
            </button>
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto observatory-scroll divide-y divide-slate-200 dark:divide-slate-800/80">
        {isLoading && events.length === 0 ? (
          <div className="p-4 flex flex-col gap-3">
            {Array.from({ length: 7 }).map((_, idx) => (
              <div key={idx} className="animate-pulse flex items-center justify-between gap-3 py-1">
                <div className="flex flex-col gap-1.5 flex-1">
                  <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
                  <div className="h-2.5 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
                </div>
                <div className="h-6 w-12 bg-slate-200 dark:bg-slate-800 rounded" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="p-6 text-center">
            <p className="text-xs text-red-500 dark:text-red-400 mb-3">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium transition-colors"
            >
              Riprova caricamento
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Nessun terremoto trovato per i filtri impostati. Prova ad abbassare la magnitudo minima o ampliare la finestra temporale.
          </div>
        ) : variant === 'full' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#07090E] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 sticky top-0">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Magnitudo</th>
                  <th className="py-2.5 px-4 font-medium">Intensità</th>
                  <th className="py-2.5 px-4 font-medium">Località</th>
                  <th className="py-2.5 px-4 font-medium text-right">Profondità</th>
                  <th className="py-2.5 px-4 font-medium text-right">Coordinate</th>
                  <th className="py-2.5 px-4 font-medium text-right">Rilevato</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {events.map((ev) => {
                  const sev = getMagnitudeSeverity(ev.magnitude);
                  const active = selectedEventId === ev.id;
                  return (
                    <tr
                      key={ev.id}
                      onClick={() => onSelectEvent(ev)}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? 'bg-cyan-500/10'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono font-bold text-sm" style={{ color: sev.color }}>
                        {ev.magnitude.toFixed(1)}
                      </td>
                      <td className={`py-2.5 px-4 font-medium ${sev.textClass}`}>
                        {sev.label}
                      </td>
                      <td className="py-2.5 px-4 text-slate-900 dark:text-slate-100 font-medium">
                        {ev.place}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-600 dark:text-slate-300">
                        {ev.depthKm.toFixed(1)} km
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {ev.lat.toFixed(2)}°, {ev.lng.toFixed(2)}°
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatRelativeTimeIt(ev.time)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          events.map((ev) => {
            const sev = getMagnitudeSeverity(ev.magnitude);
            const active = selectedEventId === ev.id;
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEvent(ev)}
                className={`w-full text-left px-3.5 py-3 flex items-center justify-between gap-3 transition-colors ${
                  active
                    ? 'bg-cyan-500/10'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {ev.place}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className={`font-medium ${sev.textClass}`}>{sev.label}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{ev.depthKm.toFixed(0)} km</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeTimeIt(ev.time)}</span>
                  </div>
                </div>
                <div
                  className="font-mono text-base font-bold shrink-0 text-right min-w-[44px]"
                  style={{ color: sev.color }}
                >
                  {ev.magnitude.toFixed(1)}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
