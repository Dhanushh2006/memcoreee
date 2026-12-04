import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useRuntime } from '../../context/RuntimeContext';
import type { HeapObject, MemoryBlock } from '../../types/runtime';

type GenerationFilter = 'ALL' | 'YOUNG' | 'OLD' | 'FREE';

function getBlockColors(
  block: MemoryBlock,
  obj: HeapObject | undefined,
  isSelected: boolean
): { bg: string; border: string; text: string; label: string } {
  if (!block.allocated || !obj) {
    return {
      bg: 'bg-slate-800/50 hover:bg-slate-700/60',
      border: 'border-slate-700/70',
      text: 'text-slate-400',
      label: 'FREE',
    };
  }

  if (obj.lastAction === 'PROMOTED') {
    return {
      bg: 'bg-amber-500/25 hover:bg-amber-500/35',
      border: isSelected ? 'border-white ring-2 ring-amber-400' : 'border-amber-500/80',
      text: 'text-amber-200',
      label: 'PROMOTED',
    };
  }

  if (obj.lastAction === 'SURVIVED') {
    return {
      bg: 'bg-emerald-500/25 hover:bg-emerald-500/35',
      border: isSelected ? 'border-white ring-2 ring-emerald-400' : 'border-emerald-500/80',
      text: 'text-emerald-200',
      label: 'SURVIVED',
    };
  }

  if (obj.generation === 'OLD') {
    return {
      bg: 'bg-violet-500/25 hover:bg-violet-500/35',
      border: isSelected ? 'border-white ring-2 ring-violet-400' : 'border-violet-500/75',
      text: 'text-violet-200',
      label: 'OLD',
    };
  }

  return {
    bg: 'bg-cyan-500/25 hover:bg-cyan-500/35',
    border: isSelected ? 'border-white ring-2 ring-cyan-400' : 'border-cyan-500/75',
    text: 'text-cyan-200',
    label: 'YOUNG',
  };
}

export const LiveHeapVisualizer: React.FC<{ showGraph?: boolean }> = ({
  showGraph = true,
}) => {
  const { snapshot, selectedObjectId, setSelectedObjectId } = useRuntime();
  const [filter, setFilter] = useState<GenerationFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const objectMap = useMemo(() => {
    const map = new Map<number, HeapObject>();
    for (const obj of snapshot.objects) {
      map.set(obj.id, obj);
    }
    return map;
  }, [snapshot.objects]);

  const rememberedSet = useMemo(
    () => new Set<number>(snapshot.rememberedSetIds),
    [snapshot.rememberedSetIds]
  );

  const filteredBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.blocks.filter((block) => {
      const obj = block.objectId ? objectMap.get(block.objectId) : undefined;
      if (filter === 'FREE' && block.allocated) return false;
      if (filter === 'YOUNG' && (!obj || obj.generation !== 'YOUNG')) return false;
      if (filter === 'OLD' && (!obj || obj.generation !== 'OLD')) return false;
      if (q) {
        if (!block.allocated || !obj) return false;
        const idStr = `${obj.id}`;
        const addrStr = `0x${obj.virtualAddress.toString(16)}`;
        return (
          idStr.includes(q) ||
          `obj#${idStr}`.includes(q) ||
          addrStr.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [snapshot.blocks, objectMap, filter, searchQuery]);

  const selectedObj =
    selectedObjectId !== null ? objectMap.get(selectedObjectId) ?? null : null;

  const incomingReferences = useMemo(() => {
    if (!selectedObj) return [];
    const callers: Array<{ fromId: number; field: string; generation: string }> = [];
    for (const obj of snapshot.objects) {
      for (const [field, val] of Object.entries(obj.fields)) {
        if (val.kind === 'ref' && val.objectId === selectedObj.id) {
          callers.push({ fromId: obj.id, field, generation: obj.generation });
        }
      }
    }
    return callers;
  }, [selectedObj, snapshot.objects]);

  const rootHoldersForSelected = useMemo(() => {
    if (!selectedObj) return [];
    const holders: string[] = [];
    snapshot.stack.forEach((v, idx) => {
      if (v.kind === 'ref' && v.objectId === selectedObj.id) holders.push(`stack[${idx}]`);
    });
    for (const [k, v] of Object.entries(snapshot.locals)) {
      if (v.kind === 'ref' && v.objectId === selectedObj.id) holders.push(`local:${k}`);
    }
    for (const [k, v] of Object.entries(snapshot.globals)) {
      if (v.kind === 'ref' && v.objectId === selectedObj.id) holders.push(`global:@${k}`);
    }
    return holders;
  }, [selectedObj, snapshot.stack, snapshot.locals, snapshot.globals]);

  // Build SVG object reference graph nodes and edges
  const graphLayout = useMemo(() => {
    const youngObjs = snapshot.objects.filter((o) => o.generation === 'YOUNG');
    const oldObjs = snapshot.objects.filter((o) => o.generation === 'OLD');

    const rootItems: Array<{ label: string; targetId: number }> = [];
    snapshot.stack.forEach((v, i) => {
      if (v.kind === 'ref') rootItems.push({ label: `stack[${i}]`, targetId: v.objectId });
    });
    Object.entries(snapshot.locals).forEach(([k, v]) => {
      if (v.kind === 'ref') rootItems.push({ label: `local:${k}`, targetId: v.objectId });
    });
    Object.entries(snapshot.globals).forEach(([k, v]) => {
      if (v.kind === 'ref') rootItems.push({ label: `@${k}`, targetId: v.objectId });
    });

    const width = 720;
    const maxCol = Math.max(rootItems.length, youngObjs.length, oldObjs.length, 1);
    const height = Math.max(240, maxCol * 54 + 48);

    const nodeCoords = new Map<number, { x: number; y: number; obj: HeapObject }>();
    youngObjs.forEach((obj, idx) => {
      nodeCoords.set(obj.id, {
        x: 330,
        y: 44 + idx * 52,
        obj,
      });
    });
    oldObjs.forEach((obj, idx) => {
      nodeCoords.set(obj.id, {
        x: 560,
        y: 44 + idx * 52,
        obj,
      });
    });

    const rootNodes = rootItems.map((r, idx) => ({
      ...r,
      x: 90,
      y: 44 + idx * 46,
    }));

    return { width, height, nodeCoords, rootNodes };
  }, [snapshot.objects, snapshot.stack, snapshot.locals, snapshot.globals]);

  const { fragmentation, config } = snapshot;

  return (
    <div className="bg-[#11151C] border border-slate-800/80 rounded-lg overflow-hidden">
      {/* Header & Search / Filter Controls */}
      <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Live Heap Address Space ({config.totalCapacity}B)
          </h3>
          <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-3 tabular-nums">
            <span>Used {fragmentation.usedMemory}B</span>
            <span className="text-slate-600">·</span>
            <span>Free {fragmentation.freeMemory}B</span>
            <span className="text-slate-600">·</span>
            <span>Largest Free {fragmentation.largestContiguousFreeBlock}B</span>
            <span className="text-slate-600">·</span>
            <span>
              Fragmentation {(fragmentation.externalFragmentation * 100).toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search obj# or 0xaddr..."
              aria-label="Search heap objects"
              className="bg-[#090B0E] border border-slate-700/80 rounded-md pl-8 pr-2.5 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 w-44 font-mono"
            />
          </div>

          <div className="flex items-center bg-[#090B0E] border border-slate-800 rounded-md p-0.5 text-xs">
            {(['ALL', 'YOUNG', 'OLD', 'FREE'] as GenerationFilter[]).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab === 'ALL'
                  ? 'All'
                  : tab === 'YOUNG'
                  ? 'Young'
                  : tab === 'OLD'
                  ? 'Old'
                  : 'Free'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="px-4 py-2 bg-[#0D1015] border-b border-slate-800/60 flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-cyan-500/80 inline-block" />
          Young Generation
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-violet-500/80 inline-block" />
          Old Generation
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500/80 inline-block" />
          Survived GC
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-amber-500/80 inline-block" />
          Promoted to Old
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-slate-700 inline-block" />
          Free Block
        </span>
      </div>

      {/* Proportional Contiguous Physical Block Map */}
      <div className="p-4 space-y-4">
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono mb-1.5">
            <span>0x10000</span>
            <span>First-Fit Contiguous Heap Map ({snapshot.blocks.length} blocks)</span>
            <span>0x{(0x10000 + config.totalCapacity).toString(16)}</span>
          </div>
          <div className="w-full h-14 bg-[#090B0E] border border-slate-800 rounded-md p-1 flex items-stretch gap-0.5 overflow-hidden">
            {snapshot.blocks.map((block) => {
              const obj = block.objectId ? objectMap.get(block.objectId) : undefined;
              const isSelected =
                block.allocated && block.objectId !== null && block.objectId === selectedObjectId;
              const colors = getBlockColors(block, obj, isSelected);
              const widthPct = (block.size / config.totalCapacity) * 100;
              const isDimmed =
                filteredBlocks.length !== snapshot.blocks.length &&
                !filteredBlocks.some((fb) => fb.startAddress === block.startAddress);

              return (
                <button
                  key={`${block.startAddress}-${block.size}`}
                  type="button"
                  onClick={() => {
                    if (block.allocated && block.objectId !== null) {
                      setSelectedObjectId(block.objectId);
                    }
                  }}
                  style={{ width: `${Math.max(widthPct, 1.2)}%` }}
                  title={
                    block.allocated && obj
                      ? `obj#${obj.id} · ${obj.size}B · ${obj.generation} · age ${obj.age} · 0x${obj.virtualAddress.toString(16)}`
                      : `FREE · ${block.size}B · 0x${block.virtualAddress.toString(16)}`
                  }
                  className={`h-full rounded-xs border transition-all flex flex-col items-center justify-center px-1 overflow-hidden ${colors.bg} ${colors.border} ${
                    isDimmed ? 'opacity-25' : 'opacity-100'
                  } ${block.allocated ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  {widthPct >= 4.5 && (
                    <span className={`font-mono text-[10px] font-semibold truncate ${colors.text}`}>
                      {block.allocated && obj ? `#${obj.id}` : 'FREE'}
                    </span>
                  )}
                  {widthPct >= 7 && (
                    <span className="font-mono text-[9px] text-slate-300/80 truncate tabular-nums">
                      {block.size}B
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Block Grid + Object Inspector Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Memory Block Table */}
          <div className="lg:col-span-7 border border-slate-800/80 rounded-md overflow-hidden bg-[#0D1015]">
            <div className="px-3 py-2 border-b border-slate-800/80 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                Memory Blocks ({filteredBlocks.length})
              </span>
              <span className="text-slate-400 font-mono tabular-nums">
                Free Blocks: {fragmentation.freeBlockCount}
              </span>
            </div>
            <div className="max-h-72 overflow-y-auto">
              {filteredBlocks.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No memory blocks match the active filter.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#090B0E] text-slate-400 border-b border-slate-800/80 sticky top-0">
                    <tr>
                      <th className="py-2 px-3 font-medium">Address</th>
                      <th className="py-2 px-3 font-medium">Block</th>
                      <th className="py-2 px-3 font-medium">State</th>
                      <th className="py-2 px-3 font-medium text-right">Size</th>
                      <th className="py-2 px-3 font-medium text-right">Age</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                    {filteredBlocks.map((block) => {
                      const obj = block.objectId ? objectMap.get(block.objectId) : undefined;
                      const isSelected =
                        block.allocated && obj && obj.id === selectedObjectId;
                      const colors = getBlockColors(block, obj, !!isSelected);
                      return (
                        <tr
                          key={`${block.startAddress}-${block.size}`}
                          onClick={() => {
                            if (obj) setSelectedObjectId(obj.id);
                          }}
                          className={`transition-colors ${
                            obj ? 'cursor-pointer hover:bg-slate-800/50' : 'text-slate-500'
                          } ${isSelected ? 'bg-slate-800/80' : ''}`}
                        >
                          <td className="py-2 px-3 text-slate-300">
                            0x{block.virtualAddress.toString(16)}
                          </td>
                          <td className="py-2 px-3">
                            {obj ? (
                              <span className="text-white font-medium">obj#{obj.id}</span>
                            ) : (
                              <span className="text-slate-500">free</span>
                            )}
                          </td>
                          <td className={`py-2 px-3 ${colors.text}`}>
                            {colors.label}
                            {obj && rememberedSet.has(obj.id) ? ' · RSet' : ''}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-200">{block.size}B</td>
                          <td className="py-2 px-3 text-right text-slate-300">
                            {obj ? obj.age : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Object Inspector Panel */}
          <div className="lg:col-span-5 border border-slate-800/80 rounded-md bg-[#0D1015] p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
              <span className="text-xs font-semibold text-white">Object Inspector</span>
              {selectedObj && (
                <span className="font-mono text-xs text-cyan-300">
                  obj#{selectedObj.id}
                </span>
              )}
            </div>

            {!selectedObj ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Select an allocated block or execute a bytecode program to inspect object fields, generation, age, and references.
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-y-2 gap-x-4 font-mono tabular-nums">
                  <div className="text-slate-400">Virtual Address</div>
                  <div className="text-slate-100 text-right">
                    0x{selectedObj.virtualAddress.toString(16)} (+{selectedObj.address}B)
                  </div>
                  <div className="text-slate-400">Size</div>
                  <div className="text-slate-100 text-right">{selectedObj.size} bytes</div>
                  <div className="text-slate-400">Generation</div>
                  <div
                    className={`text-right font-semibold ${
                      selectedObj.generation === 'OLD'
                        ? 'text-violet-300'
                        : 'text-cyan-300'
                    }`}
                  >
                    {selectedObj.generation}
                  </div>
                  <div className="text-slate-400">Survival Age</div>
                  <div className="text-slate-100 text-right">
                    {selectedObj.age} / {config.promotionThreshold}
                  </div>
                  <div className="text-slate-400">Last GC State</div>
                  <div className="text-slate-100 text-right">{selectedObj.lastAction}</div>
                  <div className="text-slate-400">Remembered Set</div>
                  <div className="text-slate-100 text-right">
                    {rememberedSet.has(selectedObj.id) ? 'Yes (Old -> Young)' : 'No'}
                  </div>
                </div>

                {/* Roots holding this object */}
                <div className="pt-2 border-t border-slate-800/80">
                  <div className="text-slate-400 mb-1">Direct Roots</div>
                  {rootHoldersForSelected.length === 0 ? (
                    <div className="text-slate-500 font-mono">None (reachable only via heap refs or unreachable)</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 font-mono text-emerald-300">
                      {rootHoldersForSelected.map((r) => (
                        <span key={r}>{r}</span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Fields & Outgoing References */}
                <div className="pt-2 border-t border-slate-800/80">
                  <div className="text-slate-400 mb-1">Fields & References</div>
                  {Object.keys(selectedObj.fields).length === 0 ? (
                    <div className="text-slate-500 font-mono">No fields assigned</div>
                  ) : (
                    <div className="space-y-1 font-mono">
                      {Object.entries(selectedObj.fields).map(([fieldName, val]) => (
                        <div
                          key={fieldName}
                          className="flex items-center justify-between bg-[#090B0E] px-2.5 py-1.5 rounded border border-slate-800/60"
                        >
                          <span className="text-slate-300">.{fieldName}</span>
                          {val.kind === 'ref' ? (
                            <button
                              onClick={() => setSelectedObjectId(val.objectId)}
                              className="text-cyan-400 hover:text-cyan-300 underline"
                            >
                              obj#{val.objectId}
                            </button>
                          ) : (
                            <span className="text-slate-200">
                              {val.kind === 'num' ? val.value : 'null'}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Incoming References */}
                {incomingReferences.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80">
                    <div className="text-slate-400 mb-1">Referenced By</div>
                    <div className="flex flex-wrap gap-2 font-mono">
                      {incomingReferences.map((inc, idx) => (
                        <button
                          key={idx}
                          onClick={() => setSelectedObjectId(inc.fromId)}
                          className="text-violet-300 hover:text-violet-200 underline"
                        >
                          obj#{inc.fromId}.{inc.field}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Interactive SVG Object Reference Graph */}
        {showGraph && (
          <div className="border border-slate-800/80 rounded-md bg-[#0D1015] overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-800/80 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                Live Object Reference Graph (Roots → Young → Old)
              </span>
              <span className="text-slate-400 font-mono tabular-nums">
                {snapshot.objects.length} live objects · {snapshot.rememberedSetIds.length} remembered-set entries
              </span>
            </div>
            {snapshot.objects.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Heap is empty. Step or run a program to visualize roots and object pointers.
              </div>
            ) : (
              <div className="overflow-x-auto p-2">
                <svg
                  viewBox={`0 0 ${graphLayout.width} ${graphLayout.height}`}
                  className="w-full min-w-[640px] h-auto max-h-80"
                >
                  <defs>
                    <marker
                      id="arrow-std"
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0,0 L0,6 L6,3 z" fill="#64748B" />
                    </marker>
                    <marker
                      id="arrow-rset"
                      markerWidth="8"
                      markerHeight="8"
                      refX="6"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0,0 L0,6 L6,3 z" fill="#F59E0B" />
                    </marker>
                  </defs>

                  {/* Column Labels */}
                  <text x="90" y="18" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="monospace">
                    ROOTS
                  </text>
                  <text x="330" y="18" textAnchor="middle" fill="#22D3EE" fontSize="11" fontFamily="monospace">
                    YOUNG GEN
                  </text>
                  <text x="560" y="18" textAnchor="middle" fill="#A78BFA" fontSize="11" fontFamily="monospace">
                    OLD GEN
                  </text>

                  {/* Root -> Object Edges */}
                  {graphLayout.rootNodes.map((rn, idx) => {
                    const target = graphLayout.nodeCoords.get(rn.targetId);
                    if (!target) return null;
                    return (
                      <line
                        key={`root-edge-${idx}`}
                        x1={rn.x + 56}
                        y1={rn.y}
                        x2={target.x - 56}
                        y2={target.y}
                        stroke="#475569"
                        strokeWidth="1.5"
                        markerEnd="url(#arrow-std)"
                      />
                    );
                  })}

                  {/* Object -> Object Edges */}
                  {Array.from(graphLayout.nodeCoords.values()).flatMap((fromNode) =>
                    fromNode.obj.references.map((targetId) => {
                      const toNode = graphLayout.nodeCoords.get(targetId);
                      if (!toNode) return null;
                      const isOldToYoung =
                        fromNode.obj.generation === 'OLD' &&
                        toNode.obj.generation === 'YOUNG';
                      return (
                        <line
                          key={`obj-edge-${fromNode.obj.id}-${targetId}`}
                          x1={fromNode.x + (fromNode.x < toNode.x ? 54 : -54)}
                          y1={fromNode.y}
                          x2={toNode.x + (fromNode.x < toNode.x ? -56 : 56)}
                          y2={toNode.y}
                          stroke={isOldToYoung ? '#F59E0B' : '#64748B'}
                          strokeWidth={isOldToYoung ? '2' : '1.5'}
                          strokeDasharray={isOldToYoung ? '4 3' : undefined}
                          markerEnd={isOldToYoung ? 'url(#arrow-rset)' : 'url(#arrow-std)'}
                        />
                      );
                    })
                  )}

                  {/* Root Nodes */}
                  {graphLayout.rootNodes.map((rn, idx) => (
                    <g key={`root-node-${idx}`} transform={`translate(${rn.x}, ${rn.y})`}>
                      <rect
                        x="-56"
                        y="-14"
                        width="112"
                        height="28"
                        rx="4"
                        fill="#11151C"
                        stroke="#334155"
                      />
                      <text
                        x="0"
                        y="4"
                        textAnchor="middle"
                        fill="#E2E8F0"
                        fontSize="11"
                        fontFamily="monospace"
                      >
                        {rn.label.length > 14 ? `${rn.label.slice(0, 13)}…` : rn.label}
                      </text>
                    </g>
                  ))}

                  {/* Object Nodes */}
                  {Array.from(graphLayout.nodeCoords.values()).map(({ x, y, obj }) => {
                    const isSelected = obj.id === selectedObjectId;
                    const strokeColor =
                      obj.lastAction === 'PROMOTED'
                        ? '#F59E0B'
                        : obj.lastAction === 'SURVIVED'
                        ? '#10B981'
                        : obj.generation === 'OLD'
                        ? '#8B5CF6'
                        : '#06B6D4';
                    return (
                      <g
                        key={`obj-node-${obj.id}`}
                        transform={`translate(${x}, ${y})`}
                        onClick={() => setSelectedObjectId(obj.id)}
                        className="cursor-pointer"
                      >
                        <rect
                          x="-54"
                          y="-17"
                          width="108"
                          height="34"
                          rx="5"
                          fill="#090B0E"
                          stroke={strokeColor}
                          strokeWidth={isSelected ? '2.5' : '1.5'}
                        />
                        <text
                          x="0"
                          y="-1"
                          textAnchor="middle"
                          fill="#F8FAFC"
                          fontSize="11"
                          fontWeight="600"
                          fontFamily="monospace"
                        >
                          obj#{obj.id} ({obj.size}B)
                        </text>
                        <text
                          x="0"
                          y="11"
                          textAnchor="middle"
                          fill="#94A3B8"
                          fontSize="9.5"
                          fontFamily="monospace"
                        >
                          age {obj.age} · {obj.generation}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
