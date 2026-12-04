import React, { useState } from 'react';
import {
  AllocationReclamationChart,
  CollectorComparisonChart,
  FragmentationTrendChart,
  UtilizationOverTimeChart,
} from '../components/Charts/ProfilerCharts';
import { RuntimeEventTimeline } from '../components/Metrics/RuntimeEventTimeline';
import { useRuntime } from '../context/RuntimeContext';
import { SAMPLE_PROGRAMS } from '../data/samplePrograms';

export const Profiler: React.FC = () => {
  const { snapshot, comparisonResult, runComparison } = useRuntime();
  const [selectedWorkloadId, setSelectedWorkloadId] = useState<string>('mixed_allocation');

  const m = snapshot.metrics;

  const detailedMetrics = [
    { label: 'Allocated Objects', value: m.allocatedObjects, unit: 'objs' },
    { label: 'Active Objects', value: m.activeObjects, unit: 'objs' },
    { label: 'Reclaimed Objects', value: m.reclaimedObjects, unit: 'objs' },
    { label: 'Promoted Objects', value: m.promotedObjects, unit: 'objs' },
    { label: 'Memory Allocated', value: m.memoryAllocated, unit: 'B' },
    { label: 'Memory Reclaimed', value: m.memoryReclaimed, unit: 'B' },
    { label: 'Young Utilization', value: `${m.youngUtilizationPct}%`, unit: `${m.youngUsed}/${m.youngCapacity}B` },
    { label: 'Old Utilization', value: `${m.oldUtilizationPct}%`, unit: `${m.oldUsed}/${m.oldCapacity}B` },
    { label: 'Minor GC Count', value: m.minorGcCount, unit: 'cycles' },
    { label: 'Major GC Count', value: m.majorGcCount, unit: 'cycles' },
    { label: 'Heap Utilization', value: `${m.heapUtilizationPct}%`, unit: `${m.totalUsed}/${m.totalCapacity}B` },
    { label: 'External Fragmentation', value: `${m.externalFragmentationPct}%`, unit: `max ${m.largestFreeBlock}B` },
    { label: 'Allocation Failures', value: m.allocationFailures, unit: 'errors' },
    { label: 'Objects Inspected', value: m.objectsInspected, unit: 'visits' },
  ];

  const handleCompare = () => {
    const workload = SAMPLE_PROGRAMS.find((p) => p.id === selectedWorkloadId);
    if (workload) {
      runComparison(workload);
    }
  };

  return (
    <div className="space-y-6">
      {/* 14-Metric Telemetry Grid */}
      <div className="bg-[#11151C] border border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Runtime Telemetry Matrix</h2>
            <p className="text-xs text-slate-400">
              All figures derived directly from live VM events and allocator state
            </p>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {snapshot.instructionCount} instructions executed
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-px bg-slate-800/80">
          {detailedMetrics.map((item) => (
            <div key={item.label} className="bg-[#0D1015] p-3">
              <div className="text-[11px] text-slate-400 truncate">{item.label}</div>
              <div className="text-base font-mono font-semibold text-white tabular-nums mt-1">
                {item.value}
              </div>
              <div className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
                {item.unit}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Time-Series Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <UtilizationOverTimeChart data={snapshot.metricHistory} />
        <AllocationReclamationChart data={snapshot.metricHistory} />
        <FragmentationTrendChart data={snapshot.metricHistory} />
        {comparisonResult && (
          <CollectorComparisonChart comparison={comparisonResult} />
        )}
      </div>

      {/* Side-by-Side Collector Comparison Runner */}
      <div className="bg-[#11151C] border border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Generational GC vs Full-Heap Mark-and-Sweep
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Logical collection work is a deterministic simulation cost unit, not measured hardware wall-clock latency
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Select benchmark workload"
              value={selectedWorkloadId}
              onChange={(e) => setSelectedWorkloadId(e.target.value)}
              className="bg-[#090B0E] border border-slate-700/80 text-slate-200 text-xs rounded-md px-3 py-1.5"
            >
              {SAMPLE_PROGRAMS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <button
              onClick={handleCompare}
              className="px-3.5 py-1.5 text-xs font-medium rounded-md bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap"
            >
              Compare Collectors
            </button>
          </div>
        </div>

        {comparisonResult && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0D1015] text-slate-400 border-b border-slate-800/80">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Metric</th>
                  <th className="py-2.5 px-4 font-medium text-right text-cyan-300">
                    Generational Minor/Major
                  </th>
                  <th className="py-2.5 px-4 font-medium text-right text-violet-300">
                    Full-Heap Mark-Sweep
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Objects Inspected</td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.generational.objectsInspected}
                  </td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.markSweep.objectsInspected}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">
                    Logical Collection Work (Simulation Units)
                  </td>
                  <td className="py-2.5 px-4 text-right text-cyan-300 font-semibold">
                    {comparisonResult.generational.logicalWorkUnits}
                  </td>
                  <td className="py-2.5 px-4 text-right text-violet-300 font-semibold">
                    {comparisonResult.markSweep.logicalWorkUnits}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Objects Reclaimed</td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.generational.reclaimedObjects}
                  </td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.markSweep.reclaimedObjects}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Memory Reclaimed</td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.generational.memoryReclaimed} B
                  </td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.markSweep.memoryReclaimed} B
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">
                    Collection Count (Minor / Major)
                  </td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.generational.minorGcCount} /{' '}
                    {comparisonResult.generational.majorGcCount}
                  </td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.markSweep.minorGcCount} /{' '}
                    {comparisonResult.markSweep.majorGcCount}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Objects Promoted</td>
                  <td className="py-2.5 px-4 text-right text-amber-300">
                    {comparisonResult.generational.promotedObjects}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-400">
                    {comparisonResult.markSweep.promotedObjects}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 font-sans text-slate-300">Final Heap Utilization</td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.generational.heapUtilizationPct}%
                  </td>
                  <td className="py-2.5 px-4 text-right text-white">
                    {comparisonResult.markSweep.heapUtilizationPct}%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      <RuntimeEventTimeline maxHeightClass="max-h-72" />
    </div>
  );
};
