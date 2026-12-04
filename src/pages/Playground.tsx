import React from 'react';
import { Trash2 } from 'lucide-react';
import { BytecodeEditor } from '../components/CodeEditor/BytecodeEditor';
import { LiveHeapVisualizer } from '../components/HeapVisualizer/LiveHeapVisualizer';
import { MetricStrip } from '../components/Metrics/MetricStrip';
import { RuntimeEventTimeline } from '../components/Metrics/RuntimeEventTimeline';
import { VmControlBar } from '../components/RuntimeControls/VmControlBar';
import { useRuntime } from '../context/RuntimeContext';
import type { VMValue } from '../types/runtime';

function formatVMValue(val: VMValue): string {
  if (val.kind === 'num') return `${val.value}`;
  if (val.kind === 'ref') return `ref(obj#${val.objectId})`;
  return 'null';
}

export const Playground: React.FC = () => {
  const { snapshot, dropRoot, setSelectedObjectId } = useRuntime();

  const localEntries = Object.entries(snapshot.locals);
  const globalEntries = Object.entries(snapshot.globals);

  return (
    <div className="space-y-6">
      <VmControlBar />
      <MetricStrip />

      {/* Main Split: Bytecode Editor + VM Machine Registers / Roots */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7">
          <BytecodeEditor />
        </div>

        <div className="xl:col-span-5 space-y-4">
          {/* VM Machine State Header */}
          <div className="bg-[#11151C] border border-slate-800/80 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <span className="text-xs font-semibold text-white">VM Execution State</span>
              <span className="font-mono text-xs text-cyan-300 tabular-nums">
                PC {snapshot.pc} · {snapshot.instructionCount} steps · {snapshot.status}
              </span>
            </div>

            {/* Operand Stack */}
            <div>
              <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                <span>Operand Stack ({snapshot.stack.length})</span>
                <span className="font-mono text-[11px]">Top → Bottom</span>
              </div>
              {snapshot.stack.length === 0 ? (
                <div className="bg-[#090B0E] border border-slate-800/60 rounded px-3 py-2 text-xs text-slate-500 font-mono">
                  [empty stack]
                </div>
              ) : (
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {[...snapshot.stack].reverse().map((val, revIdx) => {
                    const actualIdx = snapshot.stack.length - 1 - revIdx;
                    return (
                      <div
                        key={actualIdx}
                        className="flex items-center justify-between bg-[#090B0E] border border-slate-800/60 rounded px-3 py-1.5 text-xs font-mono"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500">[{actualIdx}]</span>
                          {val.kind === 'ref' ? (
                            <button
                              onClick={() => setSelectedObjectId(val.objectId)}
                              className="text-cyan-300 hover:text-cyan-200 underline"
                            >
                              {formatVMValue(val)}
                            </button>
                          ) : (
                            <span className="text-slate-200">{formatVMValue(val)}</span>
                          )}
                        </div>
                        <button
                          onClick={() => dropRoot('stack', actualIdx)}
                          className="text-slate-500 hover:text-red-400 inline-flex items-center gap-1 text-[11px]"
                          title="Remove stack entry"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Drop</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Local Roots */}
            <div>
              <div className="text-xs text-slate-400 mb-1.5">
                Local Variables ({localEntries.length})
              </div>
              {localEntries.length === 0 ? (
                <div className="bg-[#090B0E] border border-slate-800/60 rounded px-3 py-2 text-xs text-slate-500 font-mono">
                  [no locals stored]
                </div>
              ) : (
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {localEntries.map(([slot, val]) => (
                    <div
                      key={slot}
                      className="flex items-center justify-between bg-[#090B0E] border border-slate-800/60 rounded px-3 py-1.5 text-xs font-mono"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-slate-400 truncate">{slot}</span>
                        <span className="text-slate-600">=</span>
                        {val.kind === 'ref' ? (
                          <button
                            onClick={() => setSelectedObjectId(val.objectId)}
                            className="text-cyan-300 hover:text-cyan-200 underline truncate"
                          >
                            {formatVMValue(val)}
                          </button>
                        ) : (
                          <span className="text-slate-200">{formatVMValue(val)}</span>
                        )}
                      </div>
                      <button
                        onClick={() => dropRoot('local', slot)}
                        className="text-slate-400 hover:text-red-400 inline-flex items-center gap-1 text-[11px] shrink-0"
                        title="Drop local root reference"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Drop Root</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Global Roots */}
            <div>
              <div className="text-xs text-slate-400 mb-1.5">
                Global References ({globalEntries.length})
              </div>
              {globalEntries.length === 0 ? (
                <div className="bg-[#090B0E] border border-slate-800/60 rounded px-3 py-2 text-xs text-slate-500 font-mono">
                  [no globals stored]
                </div>
              ) : (
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {globalEntries.map(([slot, val]) => (
                    <div
                      key={slot}
                      className="flex items-center justify-between bg-[#090B0E] border border-slate-800/60 rounded px-3 py-1.5 text-xs font-mono"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-violet-300 truncate">@{slot}</span>
                        <span className="text-slate-600">=</span>
                        {val.kind === 'ref' ? (
                          <button
                            onClick={() => setSelectedObjectId(val.objectId)}
                            className="text-cyan-300 hover:text-cyan-200 underline truncate"
                          >
                            {formatVMValue(val)}
                          </button>
                        ) : (
                          <span className="text-slate-200">{formatVMValue(val)}</span>
                        )}
                      </div>
                      <button
                        onClick={() => dropRoot('global', slot)}
                        className="text-slate-400 hover:text-red-400 inline-flex items-center gap-1 text-[11px] shrink-0"
                        title="Drop global root reference"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Drop Root</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Console Output */}
            <div>
              <div className="text-xs text-slate-400 mb-1.5">
                VM Console Output (PRINT)
              </div>
              <div className="bg-[#090B0E] border border-slate-800/60 rounded p-2.5 font-mono text-xs min-h-[56px] max-h-28 overflow-y-auto space-y-0.5">
                {snapshot.consoleOutput.length === 0 ? (
                  <span className="text-slate-500">[no output yet]</span>
                ) : (
                  snapshot.consoleOutput.map((line, i) => (
                    <div key={i} className="text-emerald-300">
                      &gt; {line}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Heap & Event Timeline */}
      <LiveHeapVisualizer showGraph={true} />
      <RuntimeEventTimeline maxHeightClass="max-h-60" />
    </div>
  );
};
