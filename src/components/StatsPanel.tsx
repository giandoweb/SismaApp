import React, { useMemo } from 'react';
import { CountryRegion, EarthquakeEvent } from '../types/seismic';
import { formatRelativeTimeIt, getMagnitudeSeverity } from '../services/seismicService';

interface StatsPanelProps {
  events: EarthquakeEvent[];
  selectedCountry: CountryRegion;
  minMagnitude: number;
  onSelectEventOnMap: (event: EarthquakeEvent) => void;
}

export const StatsPanel: React.FC<StatsPanelProps> = ({
  events,
  selectedCountry,
  minMagnitude,
  onSelectEventOnMap,
}) => {
  const stats = useMemo(() => {
    const count = events.length;
    const maxMag = count > 0 ? Math.max(...events.map((e) => e.magnitude)) : 0;
    const avgDepth =
      count > 0 ? events.reduce((acc, e) => acc + e.depthKm, 0) / count : 0;
    const strongCount = events.filter((e) => e.magnitude >= 4.5).length;

    const buckets = [
      { label: '< 2.0', min: -2, max: 2.0, color: '#64748B', count: 0 },
      { label: '2.0 – 2.9', min: 2.0, max: 3.0, color: '#06B6D4', count: 0 },
      { label: '3.0 – 4.4', min: 3.0, max: 4.5, color: '#F59E0B', count: 0 },
      { label: '4.5 – 5.9', min: 4.5, max: 6.0, color: '#F97316', count: 0 },
      { label: '6.0+', min: 6.0, max: 12, color: '#EF4444', count: 0 },
    ];

    for (const ev of events) {
      const b = buckets.find((x) => ev.magnitude >= x.min && ev.magnitude < x.max);
      if (b) b.count++;
    }

    const maxBucket = Math.max(1, ...buckets.map((b) => b.count));

    // Temporal activity split into 12 equal bins across the dataset span
    const minT = count > 0 ? Math.min(...events.map((e) => e.time)) : Date.now() - 3600000;
    const maxT = count > 0 ? Math.max(...events.map((e) => e.time)) : Date.now();
    const span = Math.max(60000, maxT - minT);
    const timeBins = Array.from({ length: 12 }, () => ({ count: 0, maxMag: 0 }));

    for (const ev of events) {
      const idx = Math.min(11, Math.floor(((ev.time - minT) / span) * 12));
      timeBins[idx].count++;
      if (ev.magnitude > timeBins[idx].maxMag) {
        timeBins[idx].maxMag = ev.magnitude;
      }
    }
    const maxTimeBin = Math.max(1, ...timeBins.map((b) => b.count));

    const strongest = [...events]
      .sort((a, b) => b.magnitude - a.magnitude || b.time - a.time)
      .slice(0, 6);

    return {
      count,
      maxMag,
      avgDepth,
      strongCount,
      buckets,
      maxBucket,
      timeBins,
      maxTimeBin,
      strongest,
    };
  }, [events]);

  return (
    <div className="flex-1 overflow-y-auto observatory-scroll p-4 sm:p-6">
      <div className="max-w-5xl mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Analisi sismica · {selectedCountry.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Statistiche calcolate sui terremoti filtrati con magnitudo M ≥ {minMagnitude.toFixed(1)}
            </p>
          </div>
        </div>

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B0F17] divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Eventi rilevati</div>
            <div className="text-2xl font-mono font-bold text-slate-900 dark:text-slate-100 mt-1">
              {stats.count}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Magnitudo massima</div>
            <div className="text-2xl font-mono font-bold text-cyan-600 dark:text-cyan-400 mt-1">
              {stats.count > 0 ? `M ${stats.maxMag.toFixed(1)}` : '—'}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Profondità media</div>
            <div className="text-2xl font-mono font-bold text-slate-900 dark:text-slate-100 mt-1">
              {stats.count > 0 ? `${stats.avgDepth.toFixed(1)} km` : '—'}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Sismi forti (M ≥ 4.5)</div>
            <div className="text-2xl font-mono font-bold text-orange-500 mt-1">
              {stats.strongCount}
            </div>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Magnitude Distribution */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B0F17] p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Distribuzione per fascia di magnitudo
            </h3>
            <div className="flex flex-col gap-3">
              {stats.buckets.map((b) => {
                const pct = Math.round((b.count / stats.maxBucket) * 100);
                return (
                  <div key={b.label} className="grid grid-cols-12 items-center gap-3 text-xs">
                    <span className="col-span-3 font-mono text-slate-600 dark:text-slate-300">
                      {b.label}
                    </span>
                    <div className="col-span-7 h-2.5 rounded-full bg-slate-100 dark:bg-slate-900 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: b.color }}
                      />
                    </div>
                    <span className="col-span-2 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {b.count}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Temporal Frequency Chart */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B0F17] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Frequenza sismica nel periodo
              </h3>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                12 intervalli
              </span>
            </div>

            <div className="h-40 flex items-end gap-1.5 pt-4 border-b border-slate-200 dark:border-slate-800">
              {stats.timeBins.map((bin, idx) => {
                const heightPct = bin.count === 0 ? 4 : Math.max(10, Math.round((bin.count / stats.maxTimeBin) * 100));
                const sev = getMagnitudeSeverity(bin.maxMag);
                return (
                  <div
                    key={idx}
                    className="flex-1 flex flex-col items-center justify-end h-full group relative"
                    title={`${bin.count} eventi (Max M ${bin.maxMag.toFixed(1)})`}
                  >
                    <div
                      className="w-full rounded-t transition-all duration-300"
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: bin.count === 0 ? 'rgba(148,163,184,0.2)' : sev.color,
                        opacity: bin.count === 0 ? 0.5 : 0.85,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-2">
              <span>Inizio finestra</span>
              <span>Adesso</span>
            </div>
          </section>
        </div>

        {/* Strongest Earthquakes Table */}
        <section className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-[#0B0F17] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Scosse più intense nel filtro attuale
            </h3>
          </div>
          {stats.strongest.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Nessun terremoto corrisponde ai criteri selezionati.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Magnitudo</th>
                    <th className="py-2.5 px-4 font-medium">Località</th>
                    <th className="py-2.5 px-4 font-medium text-right">Profondità</th>
                    <th className="py-2.5 px-4 font-medium text-right">Quando</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {stats.strongest.map((ev) => {
                    const sev = getMagnitudeSeverity(ev.magnitude);
                    return (
                      <tr
                        key={ev.id}
                        onClick={() => onSelectEventOnMap(ev)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-900/50 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono font-bold" style={{ color: sev.color }}>
                          M {ev.magnitude.toFixed(1)}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                          {ev.place}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-slate-600 dark:text-slate-300">
                          {ev.depthKm.toFixed(1)} km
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
          )}
        </section>
      </div>
    </div>
  );
};
