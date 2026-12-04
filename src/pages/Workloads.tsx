import React from 'react';
import { BarChart3, Code2, Play } from 'lucide-react';
import { CollectorComparisonChart } from '../components/Charts/ProfilerCharts';
import { LiveHeapVisualizer } from '../components/HeapVisualizer/LiveHeapVisualizer';
import { MetricStrip } from '../components/Metrics/MetricStrip';
import { useRuntime } from '../context/RuntimeContext';
import { SAMPLE_PROGRAMS } from '../data/samplePrograms';
import type { SampleProgram } from '../types/runtime';

export const Workloads: React.FC = () => {
  const {
    activeProgramId,
    loadSampleProgram,
    runInstant,
    setActivePage,
    comparisonResult,
    runComparison,
    resetVM,
  } = useRuntime();

  const handleRunWorkload = (prog: SampleProgram) => {
    loadSampleProgram(prog.id);
    runInstant();
    runComparison(prog);
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#11151C] border border-slate-800/80 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            Deterministic Bytecode Workload Laboratory
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Execute standardized memory pressure, object storm, and fragmentation benchmarks directly through the MEMCORE VM.
          </p>
        </div>
        <button
          onClick={resetVM}
          className="px-3.5 py-2 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors"
        >
          Reset Active Workload
        </button>
      </div>

      {/* Workload Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {SAMPLE_PROGRAMS.map((prog) => {
          const isActive = prog.id === activeProgramId;
          return (
            <div
              key={prog.id}
              className={`bg-[#11151C] border rounded-lg p-4 flex flex-col justify-between gap-4 ${
                isActive ? 'border-cyan-500/70' : 'border-slate-800/80'
              }`}
            >
              <div className="space-y-2">
                <div className="text-[11px] font-mono text-slate-400">
                  {prog.category}
                  {prog.recommendedConfig && (
                    <>
                      {' · '}
                      <span>
                        Young {prog.recommendedConfig.youngCapacity}B / Old{' '}
                        {prog.recommendedConfig.oldCapacity}B
                      </span>
                    </>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-white">{prog.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {prog.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
                <button
                  onClick={() => handleRunWorkload(prog)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-cyan-600 hover:bg-cyan-500 text-white transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Run Workload</span>
                </button>
                <button
                  onClick={() => {
                    loadSampleProgram(prog.id);
                    setActivePage('playground');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors"
                >
                  <Code2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>Inspect Code</span>
                </button>
                <button
                  onClick={() => runComparison(prog)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-violet-400" />
                  <span>Compare</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <MetricStrip />

      {comparisonResult && (
        <CollectorComparisonChart comparison={comparisonResult} />
      )}

      <LiveHeapVisualizer showGraph={false} />
    </div>
  );
};
