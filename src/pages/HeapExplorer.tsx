import React from 'react';
import { LiveHeapVisualizer } from '../components/HeapVisualizer/LiveHeapVisualizer';
import { MetricStrip } from '../components/Metrics/MetricStrip';
import { VmControlBar } from '../components/RuntimeControls/VmControlBar';
import { useRuntime } from '../context/RuntimeContext';

export const HeapExplorer: React.FC = () => {
  const { snapshot, setSelectedObjectId } = useRuntime();

  const rememberedObjects = snapshot.rememberedSetIds
    .map((id) => snapshot.objects.find((o) => o.id === id))
    .filter((o): o is NonNullable<typeof o> => Boolean(o));

  return (
    <div className="space-y-6">
      <VmControlBar />
      <MetricStrip />

      {/* Full Live Heap Visualizer + Object Reference Graph */}
      <LiveHeapVisualizer showGraph={true} />

      {/* Remembered Set + Reclaimed History Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Remembered Set Table */}
        <div className="bg-[#11151C] border border-slate-800/80 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between text-xs">
            <span className="font-semibold text-white">
              Remembered Set (Old → Young Write Barriers)
            </span>
            <span className="font-mono text-amber-300 tabular-nums">
              {rememberedObjects.length} entries
            </span>
          </div>
          {rememberedObjects.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No Old-to-Young references currently tracked. When an Old object stores a reference to a Young object, the write barrier records it here.
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0D1015] text-slate-400 border-b border-slate-800/80">
                  <tr>
                    <th className="py-2 px-3 font-medium">Old Object</th>
                    <th className="py-2 px-3 font-medium">Address</th>
                    <th className="py-2 px-3 font-medium">Young Targets Kept Alive</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono">
                  {rememberedObjects.map((oldObj) => {
                    const youngTargets = oldObj.references.filter((rid) => {
                      const target = snapshot.objects.find((o) => o.id === rid);
                      return target?.generation === 'YOUNG';
                    });
                    return (
                      <tr key={oldObj.id} className="hover:bg-slate-800/30">
                        <td className="py-2 px-3">
                          <button
                            onClick={() => setSelectedObjectId(oldObj.id)}
                            className="text-violet-300 hover:text-violet-200 underline"
                          >
                            obj#{oldObj.id}
                          </button>
                        </td>
                        <td className="py-2 px-3 text-slate-300">
                          0x{oldObj.virtualAddress.toString(16)}
                        </td>
                        <td className="py-2 px-3 text-cyan-300">
                          {youngTargets.map((id) => `obj#${id}`).join(', ')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Reclaimed Objects History */}
        <div className="bg-[#11151C] border border-slate-800/80 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between text-xs">
            <span className="font-semibold text-white">Reclaimed Objects Log</span>
            <span className="font-mono text-red-400 tabular-nums">
              {snapshot.reclaimedHistory.length} recorded
            </span>
          </div>
          {snapshot.reclaimedHistory.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No objects reclaimed yet. Drop roots or run a workload that triggers Minor/Major GC.
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0D1015] text-slate-400 border-b border-slate-800/80">
                  <tr>
                    <th className="py-2 px-3 font-medium">Object</th>
                    <th className="py-2 px-3 font-medium">Gen</th>
                    <th className="py-2 px-3 font-medium">Collector</th>
                    <th className="py-2 px-3 font-medium text-right">Size</th>
                    <th className="py-2 px-3 font-medium text-right">Step</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                  {[...snapshot.reclaimedHistory].reverse().map((rec, i) => (
                    <tr key={`${rec.id}-${i}`} className="hover:bg-slate-800/30">
                      <td className="py-2 px-3 text-red-300">obj#{rec.id}</td>
                      <td className="py-2 px-3 text-slate-300">{rec.generation}</td>
                      <td className="py-2 px-3 text-slate-300">{rec.byCollection}</td>
                      <td className="py-2 px-3 text-right text-slate-200">{rec.size}B</td>
                      <td className="py-2 px-3 text-right text-slate-400">#{rec.reclaimedAtStep}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
