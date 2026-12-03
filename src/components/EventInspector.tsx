import React from 'react';
import { X, ExternalLink, BellPlus, AlertTriangle } from 'lucide-react';
import { EarthquakeEvent } from '../types/seismic';
import {
  formatLocalDateTimeIt,
  formatRelativeTimeIt,
  formatUtcDateTime,
  getMagnitudeSeverity,
} from '../services/seismicService';
import { SeismogramCanvas } from './SeismogramCanvas';

interface EventInspectorProps {
  event: EarthquakeEvent;
  onClose: () => void;
  onCreateAlertFromEvent: (event: EarthquakeEvent) => void;
}

export const EventInspector: React.FC<EventInspectorProps> = ({
  event,
  onClose,
  onCreateAlertFromEvent,
}) => {
  const severity = getMagnitudeSeverity(event.magnitude);
  const depthPct = Math.min(100, Math.max(4, (event.depthKm / 300) * 100));

  return (
    <aside
      aria-label="Dettagli sisma"
      className="fixed sm:static inset-x-0 bottom-0 sm:inset-auto max-h-[75vh] sm:max-h-none w-full sm:w-[360px] bg-white dark:bg-[#0B0F17] border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 flex flex-col shrink-0 overflow-y-auto observatory-scroll z-[480] shadow-xl sm:shadow-none"
    >
      <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span className={`font-semibold ${severity.textClass}`}>{severity.label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{event.source}</span>
            <span aria-hidden="true">·</span>
            <span>{formatRelativeTimeIt(event.time)}</span>
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
            {event.place}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          aria-label="Chiudi dettagli"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 flex flex-col gap-4">
        {/* Primary Magnitude + Depth Readout */}
        <div className="grid grid-cols-2 gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">Magnitudo</div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-3xl font-mono font-bold" style={{ color: severity.color }}>
                {event.magnitude.toFixed(1)}
              </span>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 uppercase">
                {event.magType}
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-0.5">Profondità ipocentro</div>
            <div className="flex items-baseline gap-1">
              <span className="text-3xl font-mono font-bold text-slate-900 dark:text-slate-100">
                {event.depthKm.toFixed(1)}
              </span>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">km</span>
            </div>
          </div>
        </div>

        {/* Tsunami Warning if present */}
        {event.tsunami && (
          <div className="flex items-center gap-2.5 p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Possibile avviso tsunami associato all'evento</span>
          </div>
        )}

        {/* Depth classification bar */}
        <div>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span>Profilo profondità</span>
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {event.depthKm < 70 ? 'Superficiale' : event.depthKm < 300 ? 'Intermedio' : 'Profondo'}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-cyan-500 transition-all duration-300"
              style={{ width: `${depthPct}%` }}
            />
          </div>
        </div>

        {/* Simulated P/S Seismogram */}
        <SeismogramCanvas
          magnitude={event.magnitude}
          depthKm={event.depthKm}
          eventId={event.id}
        />

        {/* Geophysical Metadata Table */}
        <dl className="grid grid-cols-1 gap-2.5 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500 dark:text-slate-400">Ora locale</dt>
            <dd className="font-mono text-slate-900 dark:text-slate-200">
              {formatLocalDateTimeIt(event.time)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500 dark:text-slate-400">Ora UTC</dt>
            <dd className="font-mono text-slate-700 dark:text-slate-300">
              {formatUtcDateTime(event.time)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500 dark:text-slate-400">Coordinate</dt>
            <dd className="font-mono text-slate-900 dark:text-slate-200">
              {event.lat.toFixed(3)}°, {event.lng.toFixed(3)}°
            </dd>
          </div>
          {event.felt !== null && event.felt > 0 && (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Segnalazioni avvertite</dt>
              <dd className="font-mono text-slate-900 dark:text-slate-200">
                {event.felt} persone
              </dd>
            </div>
          )}
        </dl>

        {/* Actions */}
        <div className="flex flex-col gap-2 pt-2">
          <button
            type="button"
            onClick={() => onCreateAlertFromEvent(event)}
            className="w-full py-2 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <BellPlus className="w-4 h-4 shrink-0" />
            <span>Crea alert per questa zona</span>
          </button>

          <a
            href={event.url}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2 px-4 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span>Rapporto ufficiale {event.source}</span>
          </a>
        </div>
      </div>
    </aside>
  );
};
