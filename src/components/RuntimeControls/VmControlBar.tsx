import React from 'react';
import {
  FastForward,
  Pause,
  Play,
  Recycle,
  RotateCcw,
  SkipForward,
  Square,
  Trash2,
} from 'lucide-react';
import { SAMPLE_PROGRAMS } from '../../data/samplePrograms';
import { useRuntime } from '../../context/RuntimeContext';

interface VmControlBarProps {
  compact?: boolean;
}

export const VmControlBar: React.FC<VmControlBarProps> = ({ compact = false }) => {
  const {
    snapshot,
    activeProgramId,
    isAutoStepping,
    stepDelayMs,
    setStepDelayMs,
    loadSampleProgram,
    stepVM,
    runAnimated,
    runInstant,
    pauseVM,
    resumeVM,
    stopVM,
    resetVM,
    runMinorGC,
    runMajorGC,
  } = useRuntime();

  const isRunning = isAutoStepping || snapshot.status === 'RUNNING';
  const isPaused = snapshot.status === 'PAUSED';

  return (
    <div className="bg-[#11151C] border border-slate-800/80 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Example Loader + Execution Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="sample-program-select">
          Load Example Program
        </label>
        <select
          id="sample-program-select"
          value={
            SAMPLE_PROGRAMS.some((p) => p.id === activeProgramId)
              ? activeProgramId
              : ''
          }
          onChange={(e) => {
            if (e.target.value) loadSampleProgram(e.target.value);
          }}
          className="bg-[#090B0E] border border-slate-700/80 text-slate-200 text-xs rounded-md px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-cyan-500"
        >
          <option value="" disabled>
            Load Example...
          </option>
          {SAMPLE_PROGRAMS.map((prog) => (
            <option key={prog.id} value={prog.id}>
              {prog.title}
            </option>
          ))}
        </select>

        {!isRunning && !isPaused && (
          <button
            onClick={runAnimated}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run</span>
          </button>
        )}

        {isRunning && (
          <button
            onClick={pauseVM}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-amber-600 hover:bg-amber-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Pause className="w-3.5 h-3.5" />
            <span>Pause</span>
          </button>
        )}

        {isPaused && !isAutoStepping && (
          <button
            onClick={resumeVM}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Resume</span>
          </button>
        )}

        <button
          onClick={() => stepVM()}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          <SkipForward className="w-3.5 h-3.5 text-cyan-400" />
          <span>Step</span>
        </button>

        <button
          onClick={runInstant}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors whitespace-nowrap shrink-0"
          title="Execute remaining instructions immediately"
        >
          <FastForward className="w-3.5 h-3.5 text-emerald-400" />
          <span>Run All</span>
        </button>

        <button
          onClick={stopVM}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-300 transition-colors whitespace-nowrap shrink-0"
        >
          <Square className="w-3.5 h-3.5 text-red-400" />
          <span>Stop</span>
        </button>

        <button
          onClick={resetVM}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-300 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {/* Right: GC Triggers + Speed */}
      {!compact && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-slate-400 mr-1">
            <span>Step Delay</span>
            <select
              aria-label="Execution Step Delay"
              value={stepDelayMs}
              onChange={(e) => setStepDelayMs(Number(e.target.value))}
              className="bg-[#090B0E] border border-slate-700/80 text-slate-200 text-xs rounded px-2 py-1 font-mono"
            >
              <option value={30}>30ms</option>
              <option value={120}>120ms</option>
              <option value={300}>300ms</option>
              <option value={600}>600ms</option>
            </select>
          </div>

          <button
            onClick={() => runMinorGC()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-700/60 text-cyan-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Recycle className="w-3.5 h-3.5 text-cyan-400" />
            <span>Run Minor GC</span>
          </button>

          <button
            onClick={() => runMajorGC()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-violet-950/60 hover:bg-violet-900/60 border border-violet-700/60 text-violet-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5 text-violet-400" />
            <span>Run Major GC</span>
          </button>
        </div>
      )}
    </div>
  );
};
