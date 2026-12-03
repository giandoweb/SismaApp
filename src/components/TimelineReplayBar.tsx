import React from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { formatLocalDateTimeIt } from '../services/seismicService';

interface TimelineReplayBarProps {
  isActive: boolean;
  isPlaying: boolean;
  progress: number; // 0 to 1
  speed: 1 | 5 | 10;
  currentTimestamp: number | null;
  revealedCount: number;
  totalCount: number;
  onTogglePlay: () => void;
  onReset: () => void;
  onScrub: (value: number) => void;
  onChangeSpeed: (speed: 1 | 5 | 10) => void;
}

export const TimelineReplayBar: React.FC<TimelineReplayBarProps> = ({
  isActive,
  isPlaying,
  progress,
  speed,
  currentTimestamp,
  revealedCount,
  totalCount,
  onTogglePlay,
  onReset,
  onScrub,
  onChangeSpeed,
}) => {
  return (
    <div className="absolute bottom-3 right-3 sm:right-14 z-[450] flex items-center gap-2.5 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 shadow-sm max-w-[calc(100%-24px)] sm:max-w-[520px]">
      <button
        type="button"
        onClick={onTogglePlay}
        disabled={totalCount === 0}
        className="w-8 h-8 rounded-md bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
        title={isPlaying ? 'Pausa animazione temporale' : 'Avvia animazione temporale terremoti'}
        aria-label={isPlaying ? 'Pausa animazione' : 'Avvia animazione'}
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      {isActive && (
        <button
          type="button"
          onClick={onReset}
          className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          title="Mostra tutti gli eventi"
          aria-label="Ripristina tutti gli eventi"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      )}

      <div className="flex flex-col min-w-[140px] sm:min-w-[210px] flex-1">
        <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 mb-1 gap-3">
          <span className="truncate font-medium">
            {isActive && currentTimestamp
              ? formatLocalDateTimeIt(currentTimestamp)
              : 'Riproduzione temporale'}
          </span>
          <span className="font-mono text-slate-500 dark:text-slate-400 shrink-0">
            {isActive ? `${revealedCount}/${totalCount}` : `${totalCount} eventi`}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          onChange={(e) => onScrub(Number(e.target.value) / 1000)}
          disabled={totalCount === 0}
          aria-label="Cursore animazione temporale"
          className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
        />
      </div>

      <div className="hidden sm:flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0">
        {([1, 5, 10] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onChangeSpeed(s)}
            className={`px-2 py-1 text-[11px] font-mono rounded transition-colors ${
              speed === s
                ? 'bg-white dark:bg-slate-800 text-cyan-600 dark:text-cyan-400 font-semibold shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
};
