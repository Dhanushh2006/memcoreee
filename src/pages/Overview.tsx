import React from 'react';
import { ArrowRight } from 'lucide-react';
import {
  AllocationReclamationChart,
  UtilizationOverTimeChart,
} from '../components/Charts/ProfilerCharts';
import { LiveHeapVisualizer } from '../components/HeapVisualizer/LiveHeapVisualizer';
import { MetricStrip } from '../components/Metrics/MetricStrip';
import { RuntimeEventTimeline } from '../components/Metrics/RuntimeEventTimeline';
import { VmControlBar } from '../components/RuntimeControls/VmControlBar';
import { useRuntime } from '../context/RuntimeContext';
import { SAMPLE_PROGRAMS } from '../data/samplePrograms';

export const Overview: React.FC = () => {
  const { snapshot, setActivePage, activeProgramId, loadSampleProgram, runInstant } =
    useRuntime();

  const activeSample = SAMPLE_PROGRAMS.find((p) => p.id === activeProgramId);

  return (
    <div className="space-y-6">
      {/* Concise Header & Quick Workflow Actions */}
      <section className="bg-[#11151C] border border-slate-800/80 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <div className="text-xs font-mono text-cyan-400">
            Smarter Memory. Predictable Execution.
          </div>
          <h1 className="text-2xl font-display font-bold text-white tracking-tight">
            MEMCORE Edge Runtime & Memory Intelligence Lab
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Deterministic bytecode virtual machine with a two-generation simulated heap,
            write-barrier remembered set, first-fit free-list allocator, and live block inspection.
            {activeSample ? ` Loaded program: ${activeSample.title}.` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => {
              loadSampleProgram('mixed_allocation');
              runInstant();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap"
          >
            <span>Run Mixed Demo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setActivePage('playground')}
            className="px-3.5 py-2 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors whitespace-nowrap"
          >
            VM Playground
          </button>
          <button
            onClick={() => setActivePage('profiler')}
            className="px-3.5 py-2 text-xs font-medium rounded-md bg-[#171C26] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors whitespace-nowrap"
          >
            Compare Collectors
          </button>
        </div>
      </section>

      {/* Live Execution Controls & KPI Strip */}
      <VmControlBar />
      <MetricStrip />

      {/* Centerpiece Live Heap Visualizer */}
      <LiveHeapVisualizer showGraph={true} />

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <UtilizationOverTimeChart data={snapshot.metricHistory} />
        <AllocationReclamationChart data={snapshot.metricHistory} />
      </div>

      {/* Live Runtime Events */}
      <RuntimeEventTimeline maxHeightClass="max-h-64" />
    </div>
  );
};
