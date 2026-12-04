import React, { useState } from 'react';
import { Recycle, ShieldAlert, Trash2 } from 'lucide-react';
import { LiveHeapVisualizer } from '../components/HeapVisualizer/LiveHeapVisualizer';
import { MetricStrip } from '../components/Metrics/MetricStrip';
import { RuntimeEventTimeline } from '../components/Metrics/RuntimeEventTimeline';
import { useRuntime } from '../context/RuntimeContext';

const WRITE_BARRIER_DEMO_PROGRAM = `; Write Barrier & Remembered Set Demonstration
ALLOC 128
GSTORE @oldHolder

; Churn transient blocks to trigger Minor GCs and promote @oldHolder to OLD
ALLOC 256
POP
ALLOC 256
POP
ALLOC 256
POP

; Now allocate a Young object and attach it ONLY to @oldHolder.child
ALLOC 64
STORE tempYoung
GLOAD @oldHolder
LOAD tempYoung
SET_FIELD child

; Remove all direct roots to the Young object
DROP_REF tempYoung
HALT`;

export const GarbageCollector: React.FC = () => {
  const {
    snapshot,
    lastGcResult,
    runMinorGC,
    runMajorGC,
    updateHeapConfig,
    setCollectorStrategy,
    compileSource,
    setSourceCode,
    runInstant,
  } = useRuntime();

  const [youngCap, setYoungCap] = useState(snapshot.config.youngCapacity);
  const [oldCap, setOldCap] = useState(snapshot.config.oldCapacity);
  const [threshold, setThreshold] = useState(snapshot.config.promotionThreshold);
  const [autoGc, setAutoGc] = useState(snapshot.config.autoGcOnPressure);

  const handleApplyConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const safeYoung = Math.max(128, Math.min(8192, Number(youngCap) || 512));
    const safeOld = Math.max(128, Math.min(16384, Number(oldCap) || 1024));
    const safeThreshold = Math.max(1, Math.min(10, Number(threshold) || 3));
    setYoungCap(safeYoung);
    setOldCap(safeOld);
    setThreshold(safeThreshold);
    updateHeapConfig({
      youngCapacity: safeYoung,
      oldCapacity: safeOld,
      totalCapacity: safeYoung + safeOld,
      promotionThreshold: safeThreshold,
      autoGcOnPressure: autoGc,
    });
  };

  const handleRunWriteBarrierDemo = () => {
    updateHeapConfig({
      youngCapacity: 512,
      oldCapacity: 1024,
      totalCapacity: 1536,
      promotionThreshold: 2,
      autoGcOnPressure: true,
    });
    setYoungCap(512);
    setOldCap(1024);
    setThreshold(2);
    setAutoGc(true);
    setSourceCode(WRITE_BARRIER_DEMO_PROGRAM);
    compileSource(WRITE_BARRIER_DEMO_PROGRAM);
    runInstant();
  };

  return (
    <div className="space-y-6">
      <MetricStrip />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Heap & Collector Configuration */}
        <form
          onSubmit={handleApplyConfig}
          className="lg:col-span-6 bg-[#11151C] border border-slate-800/80 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Heap & Generational Configuration
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Strict capacity bounds enforced by the first-fit allocator
              </p>
            </div>
            <div className="flex items-center bg-[#090B0E] border border-slate-800 rounded-md p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setCollectorStrategy('GENERATIONAL')}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  snapshot.strategy === 'GENERATIONAL'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Generational
              </button>
              <button
                type="button"
                onClick={() => setCollectorStrategy('MARK_SWEEP')}
                className={`px-2.5 py-1 rounded font-medium transition-colors ${
                  snapshot.strategy === 'MARK_SWEEP'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Full Mark-Sweep
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="text-slate-300 block">Young Capacity (B)</span>
              <input
                type="number"
                min={128}
                max={8192}
                step={64}
                value={youngCap}
                onChange={(e) => setYoungCap(Number(e.target.value))}
                className="w-full bg-[#090B0E] border border-slate-700/80 rounded-md px-3 py-2 font-mono text-slate-100 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-slate-300 block">Old Capacity (B)</span>
              <input
                type="number"
                min={128}
                max={16384}
                step={64}
                value={oldCap}
                onChange={(e) => setOldCap(Number(e.target.value))}
                className="w-full bg-[#090B0E] border border-slate-700/80 rounded-md px-3 py-2 font-mono text-slate-100 focus:outline-none focus:ring-1 focus:ring-violet-500"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-slate-300 block">Promotion Age</span>
              <input
                type="number"
                min={1}
                max={10}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-full bg-[#090B0E] border border-slate-700/80 rounded-md px-3 py-2 font-mono text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoGc}
                onChange={(e) => setAutoGc(e.target.checked)}
                className="rounded border-slate-700 bg-[#090B0E] text-cyan-500 focus:ring-cyan-500"
              />
              <span>Auto-trigger GC when allocation hits capacity</span>
            </label>

            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-md bg-cyan-600 hover:bg-cyan-500 text-white transition-colors"
            >
              Apply & Reset Heap ({youngCap + oldCap}B Total)
            </button>
          </div>
        </form>

        {/* Manual Collection Triggers & Last Cycle Telemetry */}
        <div className="lg:col-span-6 bg-[#11151C] border border-slate-800/80 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-white">Collection Execution</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Invoke Minor GC (Young + RememberedSet) or Major GC (Full Mark-Sweep)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => runMinorGC()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-cyan-950/70 hover:bg-cyan-900/70 border border-cyan-700/70 text-cyan-200 transition-colors"
              >
                <Recycle className="w-3.5 h-3.5 text-cyan-400" />
                <span>Run Minor GC</span>
              </button>
              <button
                onClick={() => runMajorGC()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-violet-950/70 hover:bg-violet-900/70 border border-violet-700/70 text-violet-200 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 text-violet-400" />
                <span>Run Major GC</span>
              </button>
            </div>
          </div>

          {!lastGcResult ? (
            <div className="py-4 text-xs text-slate-400">
              No manual or automatic GC cycle has been inspected yet in this session. Click{' '}
              <span className="text-cyan-300 font-medium">Run Minor GC</span> or{' '}
              <span className="text-violet-300 font-medium">Run Major GC</span> to observe phase output.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums">
              <div className="bg-[#090B0E] border border-slate-800/80 rounded p-2.5">
                <div className="text-slate-400 text-[11px] font-sans">Cycle Type</div>
                <div className="text-white font-semibold mt-0.5">{lastGcResult.type} GC</div>
              </div>
              <div className="bg-[#090B0E] border border-slate-800/80 rounded p-2.5">
                <div className="text-slate-400 text-[11px] font-sans">Objects Inspected</div>
                <div className="text-cyan-300 font-semibold mt-0.5">
                  {lastGcResult.inspectedCount}
                </div>
              </div>
              <div className="bg-[#090B0E] border border-slate-800/80 rounded p-2.5">
                <div className="text-slate-400 text-[11px] font-sans">Reclaimed</div>
                <div className="text-red-400 font-semibold mt-0.5">
                  {lastGcResult.reclaimedIds.length} ({lastGcResult.reclaimedBytes}B)
                </div>
              </div>
              <div className="bg-[#090B0E] border border-slate-800/80 rounded p-2.5">
                <div className="text-slate-400 text-[11px] font-sans">Survived</div>
                <div className="text-emerald-400 font-semibold mt-0.5">
                  {lastGcResult.survivedIds.length} objs
                </div>
              </div>
              <div className="bg-[#090B0E] border border-slate-800/80 rounded p-2.5">
                <div className="text-slate-400 text-[11px] font-sans">Promoted to Old</div>
                <div className="text-amber-300 font-semibold mt-0.5">
                  {lastGcResult.promotedIds.length} objs
                </div>
              </div>
              <div className="bg-[#090B0E] border border-slate-800/80 rounded p-2.5">
                <div className="text-slate-400 text-[11px] font-sans">Logical Work</div>
                <div className="text-slate-200 font-semibold mt-0.5">
                  {lastGcResult.logicalWorkUnits} units
                </div>
              </div>
            </div>
          )}

          {/* Write Barrier Verification CTA */}
          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Verify Old-to-Young Write Barrier & Remembered Set retention live
              </span>
            </div>
            <button
              onClick={handleRunWriteBarrierDemo}
              className="px-3 py-1.5 text-xs font-medium rounded-md bg-amber-600/90 hover:bg-amber-500 text-white transition-colors whitespace-nowrap"
            >
              Run Write-Barrier Demo
            </button>
          </div>
        </div>
      </div>

      <LiveHeapVisualizer showGraph={true} />
      <RuntimeEventTimeline maxHeightClass="max-h-60" />
    </div>
  );
};
