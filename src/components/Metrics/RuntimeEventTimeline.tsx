import React, { useState } from 'react';
import { useRuntime } from '../../context/RuntimeContext';
import type { RuntimeEventType } from '../../types/runtime';

const EVENT_COLORS: Record<RuntimeEventType, string> = {
  ALLOCATION: 'text-cyan-300',
  REFERENCE_CREATED: 'text-slate-300',
  ROOT_STORED: 'text-slate-300',
  ROOT_REMOVED: 'text-amber-300',
  WRITE_BARRIER: 'text-amber-400',
  MINOR_GC: 'text-cyan-400',
  MAJOR_GC: 'text-violet-400',
  PROMOTION: 'text-amber-300',
  RECLAMATION: 'text-red-400',
  ALLOCATION_FAILURE: 'text-red-400',
  VM_OUTPUT: 'text-emerald-300',
  VM_ERROR: 'text-red-400',
  VM_HALT: 'text-emerald-400',
};

export const RuntimeEventTimeline: React.FC<{ maxHeightClass?: string }> = ({
  maxHeightClass = 'max-h-72',
}) => {
  const { snapshot, setSelectedObjectId } = useRuntime();
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'GC' | 'ALLOC' | 'REFS'>('ALL');

  const events = [...snapshot.events].reverse().filter((ev) => {
    if (typeFilter === 'GC') {
      return (
        ev.type === 'MINOR_GC' ||
        ev.type === 'MAJOR_GC' ||
        ev.type === 'PROMOTION' ||
        ev.type === 'RECLAMATION'
      );
    }
    if (typeFilter === 'ALLOC') {
      return ev.type === 'ALLOCATION' || ev.type === 'ALLOCATION_FAILURE';
    }
    if (typeFilter === 'REFS') {
      return (
        ev.type === 'REFERENCE_CREATED' ||
        ev.type === 'ROOT_STORED' ||
        ev.type === 'ROOT_REMOVED' ||
        ev.type === 'WRITE_BARRIER'
      );
    }
    return true;
  });

  return (
    <div className="bg-[#11151C] border border-slate-800/80 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-white">Runtime Event Timeline</span>
          <span className="text-slate-600">·</span>
          <span className="font-mono text-slate-400 tabular-nums">
            {events.length} events
          </span>
        </div>

        <div className="flex items-center bg-[#090B0E] border border-slate-800 rounded-md p-0.5 text-xs">
          {(['ALL', 'GC', 'ALLOC', 'REFS'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setTypeFilter(tab)}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                typeFilter === tab
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab === 'ALL'
                ? 'All'
                : tab === 'GC'
                ? 'GC & Promotion'
                : tab === 'ALLOC'
                ? 'Allocations'
                : 'Roots & Barriers'}
            </button>
          ))}
        </div>
      </div>

      <div className={`${maxHeightClass} overflow-y-auto`}>
        {events.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            No runtime events recorded yet. Step or run a bytecode program to observe allocations, write barriers, and collections.
          </div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D1015] text-slate-400 border-b border-slate-800/80 sticky top-0">
              <tr>
                <th className="py-2 px-3 font-medium w-16">Step</th>
                <th className="py-2 px-3 font-medium w-36">Event</th>
                <th className="py-2 px-3 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-800/30">
                  <td className="py-2 px-3 text-slate-500">#{ev.step}</td>
                  <td className={`py-2 px-3 font-medium ${EVENT_COLORS[ev.type]}`}>
                    {ev.type}
                  </td>
                  <td className="py-2 px-3 text-slate-200 font-sans">
                    <span>{ev.message}</span>
                    {ev.objectId !== undefined && (
                      <button
                        onClick={() => setSelectedObjectId(ev.objectId!)}
                        className="ml-2 font-mono text-[11px] text-cyan-400 hover:text-cyan-300 underline"
                      >
                        Inspect obj#{ev.objectId}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
