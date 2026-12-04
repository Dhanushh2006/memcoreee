import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CollectorComparisonResult, MetricSnapshot } from '../../types/runtime';

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#0D1015',
  border: '1px solid #1E293B',
  borderRadius: '6px',
  fontSize: '12px',
  color: '#E2E8F0',
};

export const UtilizationOverTimeChart: React.FC<{ data: MetricSnapshot[] }> = ({
  data,
}) => {
  return (
    <div className="bg-[#11151C] border border-slate-800/80 rounded-lg p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-white">Heap & Generation Utilization</h3>
        <p className="text-xs text-slate-400">
          Percentage of configured capacity occupied across execution steps
        </p>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
            <XAxis dataKey="step" stroke="#64748B" fontSize={11} />
            <YAxis stroke="#64748B" fontSize={11} unit="%" domain={[0, 100]} />
            <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            <Area
              type="monotone"
              dataKey="youngUtilizationPct"
              name="Young Gen %"
              stroke="#06B6D4"
              fill="#06B6D4"
              fillOpacity={0.18}
              strokeWidth={2}
            />
            <Area
              type="monotone"
              dataKey="oldUtilizationPct"
              name="Old Gen %"
              stroke="#8B5CF6"
              fill="#8B5CF6"
              fillOpacity={0.18}
              strokeWidth={2}
            />
            <Line
              type="monotone"
              dataKey="heapUtilizationPct"
              name="Total Heap %"
              stroke="#E2E8F0"
              dot={false}
              strokeWidth={1.5}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export const AllocationReclamationChart: React.FC<{ data: MetricSnapshot[] }> = ({
  data,
}) => {
  return (
    <div className="bg-[#11151C] border border-slate-800/80 rounded-lg p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-white">
          Allocation vs Reclamation & Promotion
        </h3>
        <p className="text-xs text-slate-400">
          Cumulative objects allocated, reclaimed, and promoted to Old Generation
        </p>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
            <XAxis dataKey="step" stroke="#64748B" fontSize={11} />
            <YAxis stroke="#64748B" fontSize={11} />
            <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            <Line
              type="monotone"
              dataKey="allocatedObjects"
              name="Allocated"
              stroke="#06B6D4"
              dot={false}
              strokeWidth={2}
            />
            <Line
              type="monotone"
              dataKey="reclaimedObjects"
              name="Reclaimed"
              stroke="#EF4444"
              dot={false}
              strokeWidth={2}
            />
            <Line
              type="monotone"
              dataKey="promotedObjects"
              name="Promoted"
              stroke="#F59E0B"
              dot={false}
              strokeWidth={2}
            />
            <Line
              type="monotone"
              dataKey="activeObjects"
              name="Active Live"
              stroke="#10B981"
              dot={false}
              strokeWidth={2}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export const FragmentationTrendChart: React.FC<{ data: MetricSnapshot[] }> = ({
  data,
}) => {
  return (
    <div className="bg-[#11151C] border border-slate-800/80 rounded-lg p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-white">External Fragmentation Trend</h3>
        <p className="text-xs text-slate-400">
          1 - (Largest Contiguous Free Block / Total Free Memory) over runtime steps
        </p>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
            <XAxis dataKey="step" stroke="#64748B" fontSize={11} />
            <YAxis stroke="#64748B" fontSize={11} unit="%" domain={[0, 100]} />
            <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            <Area
              type="monotone"
              dataKey="fragmentationPct"
              name="Fragmentation %"
              stroke="#F59E0B"
              fill="#F59E0B"
              fillOpacity={0.2}
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export const CollectorComparisonChart: React.FC<{
  comparison: CollectorComparisonResult;
}> = ({ comparison }) => {
  const chartData = [
    {
      metric: 'Objects Inspected',
      Generational: comparison.generational.objectsInspected,
      MarkSweep: comparison.markSweep.objectsInspected,
    },
    {
      metric: 'Logical Work Units',
      Generational: comparison.generational.logicalWorkUnits,
      MarkSweep: comparison.markSweep.logicalWorkUnits,
    },
    {
      metric: 'Objects Reclaimed',
      Generational: comparison.generational.reclaimedObjects,
      MarkSweep: comparison.markSweep.reclaimedObjects,
    },
    {
      metric: 'Collection Cycles',
      Generational:
        comparison.generational.minorGcCount + comparison.generational.majorGcCount,
      MarkSweep:
        comparison.markSweep.minorGcCount + comparison.markSweep.majorGcCount,
    },
  ];

  return (
    <div className="bg-[#11151C] border border-slate-800/80 rounded-lg p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-white">
          Collector Strategy Comparison — {comparison.workloadName}
        </h3>
        <p className="text-xs text-slate-400">
          Identical workload executed on Generational vs Full-Heap Mark-and-Sweep instances (logical work is a simulation metric)
        </p>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
            <XAxis dataKey="metric" stroke="#64748B" fontSize={11} />
            <YAxis stroke="#64748B" fontSize={11} />
            <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            <Bar dataKey="Generational" name="Generational GC" fill="#06B6D4" radius={[3, 3, 0, 0]} />
            <Bar dataKey="MarkSweep" name="Full Mark-Sweep" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
