import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Cpu,
  FlaskConical,
  Layers,
  Menu,
  Play,
  Recycle,
  RotateCcw,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { PageId, useRuntime } from '../../context/RuntimeContext';

interface NavItem {
  id: PageId;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Runtime Overview', icon: Activity },
  { id: 'playground', label: 'VM Playground', icon: Terminal },
  { id: 'heap', label: 'Live Heap Explorer', icon: Layers },
  { id: 'collector', label: 'Garbage Collector', icon: Recycle },
  { id: 'profiler', label: 'Performance Profiler', icon: Cpu },
  { id: 'workloads', label: 'Workload Laboratory', icon: FlaskConical },
  { id: 'docs', label: 'Documentation', icon: BookOpen },
];

const PAGE_TITLES: Record<PageId, { title: string; subtitle: string }> = {
  overview: {
    title: 'Runtime Overview',
    subtitle: 'Managed edge VM telemetry, generational heap layout, and active execution state',
  },
  playground: {
    title: 'VM Playground',
    subtitle: 'Bytecode interpreter, operand stack, root slots, and step-by-step execution',
  },
  heap: {
    title: 'Live Heap Explorer',
    subtitle: 'Contiguous memory block map, object reference graph, and field inspector',
  },
  collector: {
    title: 'Garbage Collector',
    subtitle: 'Minor & Major collection cycles, promotion thresholds, and remembered set barriers',
  },
  profiler: {
    title: 'Performance Profiler',
    subtitle: 'Heap utilization, reclamation yield, fragmentation trends, and collector comparison',
  },
  workloads: {
    title: 'Workload Laboratory',
    subtitle: 'Deterministic stress benchmarks and strategy comparison suites',
  },
  docs: {
    title: 'Documentation',
    subtitle: 'Bytecode ISA specification, generational memory architecture, and cost model',
  },
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    activePage,
    setActivePage,
    snapshot,
    runMinorGC,
    runMajorGC,
    resetVM,
    runInstant,
  } = useRuntime();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const pageMeta = PAGE_TITLES[activePage];

  const statusColor =
    snapshot.status === 'ERROR'
      ? 'text-red-400'
      : snapshot.status === 'HALTED'
      ? 'text-emerald-400'
      : snapshot.status === 'RUNNING'
      ? 'text-cyan-400'
      : snapshot.status === 'PAUSED'
      ? 'text-amber-400'
      : 'text-slate-300';

  return (
    <div className="min-h-screen bg-[#090B0E] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#0D1015] border-r border-slate-800/80">
        <div className="px-5 py-5 border-b border-slate-800/80">
          <button
            onClick={() => setActivePage('overview')}
            className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 rounded"
          >
            <div className="font-display text-lg font-bold tracking-tight text-white">
              MEMCORE
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Edge Runtime & Memory Lab
            </div>
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActivePage(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-800/90 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-cyan-400' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Compact Runtime Summary in Sidebar */}
        <div className="p-4 border-t border-slate-800/80 space-y-3 text-xs">
          <div className="flex items-center justify-between text-slate-400">
            <span>VM State</span>
            <span className={`font-mono font-medium ${statusColor}`}>
              {snapshot.status}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span>Strategy</span>
            <span className="font-mono text-slate-200">
              {snapshot.strategy === 'GENERATIONAL' ? 'Generational' : 'Mark-Sweep'}
            </span>
          </div>
          <div>
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span>Young Gen</span>
              <span className="font-mono tabular-nums text-cyan-300">
                {snapshot.metrics.youngUsed}/{snapshot.metrics.youngCapacity}B
              </span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-cyan-500 transition-all duration-150"
                style={{
                  width: `${Math.min(100, snapshot.metrics.youngUtilizationPct)}%`,
                }}
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span>Old Gen</span>
              <span className="font-mono tabular-nums text-violet-300">
                {snapshot.metrics.oldUsed}/{snapshot.metrics.oldCapacity}B
              </span>
            </div>
            <div className="h-1.5 bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-violet-500 transition-all duration-150"
                style={{
                  width: `${Math.min(100, snapshot.metrics.oldUtilizationPct)}%`,
                }}
              />
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 bg-[#0D1015] border-r border-slate-800 flex flex-col z-10">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <span className="font-display text-lg font-bold text-white">MEMCORE</span>
              <button
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md ${
                      active
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar */}
        <header className="h-14 shrink-0 bg-[#0D1015] border-b border-slate-800/80 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-400 hover:text-white rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-white truncate">
                <span>{pageMeta.title}</span>
                <span className="text-slate-600 hidden sm:inline">/</span>
                <span className="text-xs font-normal text-slate-400 hidden md:inline truncate">
                  {pageMeta.subtitle}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={runInstant}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Program</span>
            </button>
            <button
              onClick={() => runMinorGC()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#151A22] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Recycle className="w-3.5 h-3.5 text-cyan-400" />
              <span>Run Minor GC</span>
            </button>
            <button
              onClick={() => runMajorGC()}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#151A22] hover:bg-slate-800 border border-slate-700/80 text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5 text-violet-400" />
              <span>Run Major GC</span>
            </button>
            <button
              onClick={resetVM}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#151A22] hover:bg-slate-800 border border-slate-700/80 text-slate-300 transition-colors whitespace-nowrap shrink-0"
              title="Reset VM and Heap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
          <div className="max-w-[1440px] mx-auto space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
};
