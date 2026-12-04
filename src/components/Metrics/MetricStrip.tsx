import React from 'react';
import { useRuntime } from '../../context/RuntimeContext';

export const MetricStrip: React.FC = () => {
  const { snapshot } = useRuntime();
  const { metrics } = snapshot;

  const items = [
    {
      label: 'Heap Utilization',
      value: `${metrics.heapUtilizationPct.toFixed(1)}%`,
      detail: `${metrics.totalUsed} / ${metrics.totalCapacity} B`,
      accent: 'text-white',
    },
    {
      label: 'Young Generation',
      value: `${metrics.youngUtilizationPct.toFixed(1)}%`,
      detail: `${metrics.youngUsed} / ${metrics.youngCapacity} B`,
      accent: 'text-cyan-300',
    },
    {
      label: 'Old Generation',
      value: `${metrics.oldUtilizationPct.toFixed(1)}%`,
      detail: `${metrics.oldUsed} / ${metrics.oldCapacity} B`,
      accent: 'text-violet-300',
    },
    {
      label: 'Active / Reclaimed',
      value: `${metrics.activeObjects} / ${metrics.reclaimedObjects}`,
      detail: `${metrics.promotedObjects} promoted · ${metrics.allocatedObjects} total`,
      accent: 'text-emerald-300',
    },
    {
      label: 'GC Cycles (Min / Maj)',
      value: `${metrics.minorGcCount} / ${metrics.majorGcCount}`,
      detail: `${metrics.objectsInspected} inspected · ${metrics.logicalWorkUnits} work`,
      accent: 'text-amber-300',
    },
    {
      label: 'External Fragmentation',
      value: `${metrics.externalFragmentationPct.toFixed(1)}%`,
      detail: `Largest free ${metrics.largestFreeBlock} B · ${metrics.freeBlockCount} holes`,
      accent: metrics.allocationFailures > 0 ? 'text-red-400' : 'text-slate-200',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-px bg-slate-800/80 border border-slate-800/80 rounded-lg overflow-hidden">
      {items.map((item) => (
        <div key={item.label} className="bg-[#11151C] p-3.5">
          <div className="text-[11px] text-slate-400 truncate">{item.label}</div>
          <div className={`text-lg font-mono font-semibold tabular-nums mt-1 ${item.accent}`}>
            {item.value}
          </div>
          <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5 truncate">
            {item.detail}
          </div>
        </div>
      ))}
    </div>
  );
};
