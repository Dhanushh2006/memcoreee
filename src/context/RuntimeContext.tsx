import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { SAMPLE_PROGRAMS } from '../data/samplePrograms';
import { VirtualMachine } from '../engine/VirtualMachine';
import { WorkloadGenerator } from '../engine/WorkloadGenerator';
import type {
  CollectorComparisonResult,
  CollectorStrategy,
  GcCycleResult,
  HeapConfig,
  ParseResult,
  SampleProgram,
  VMStateSnapshot,
} from '../types/runtime';

export type PageId =
  | 'overview'
  | 'playground'
  | 'heap'
  | 'collector'
  | 'profiler'
  | 'workloads'
  | 'docs';

interface SavedCustomProgram {
  id: string;
  title: string;
  code: string;
  updatedAt: number;
}

const STORAGE_PROGRAMS_KEY = 'memcore_saved_programs_v1';
const STORAGE_PREFS_KEY = 'memcore_preferences_v1';

interface RuntimeContextValue {
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  snapshot: VMStateSnapshot;
  sourceCode: string;
  setSourceCode: (code: string) => void;
  activeProgramId: string;
  parseResult: ParseResult;
  isAutoStepping: boolean;
  stepDelayMs: number;
  setStepDelayMs: (ms: number) => void;
  selectedObjectId: number | null;
  setSelectedObjectId: (id: number | null) => void;
  lastGcResult: GcCycleResult | null;
  savedPrograms: SavedCustomProgram[];
  comparisonResult: CollectorComparisonResult | null;
  loadSampleProgram: (programId: string) => void;
  compileSource: (code?: string) => ParseResult;
  stepVM: () => boolean;
  runAnimated: () => void;
  runInstant: () => void;
  pauseVM: () => void;
  resumeVM: () => void;
  stopVM: () => void;
  resetVM: () => void;
  runMinorGC: () => GcCycleResult;
  runMajorGC: () => GcCycleResult;
  dropRoot: (scope: 'local' | 'global' | 'stack', keyOrIndex: string | number) => void;
  updateHeapConfig: (partial: Partial<HeapConfig>) => void;
  setCollectorStrategy: (strategy: CollectorStrategy) => void;
  saveCustomProgram: (title: string, code: string) => void;
  deleteCustomProgram: (id: string) => void;
  loadCustomProgram: (program: SavedCustomProgram) => void;
  runComparison: (workload?: SampleProgram, customCode?: string) => CollectorComparisonResult;
}

const RuntimeContext = createContext<RuntimeContextValue | null>(null);

function loadStoredPreferences(): Partial<HeapConfig> | undefined {
  try {
    const raw = localStorage.getItem(STORAGE_PREFS_KEY);
    if (!raw) return undefined;
    return JSON.parse(raw) as Partial<HeapConfig>;
  } catch {
    return undefined;
  }
}

function loadStoredPrograms(): SavedCustomProgram[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROGRAMS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SavedCustomProgram[];
  } catch {
    return [];
  }
}

export const RuntimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSample = SAMPLE_PROGRAMS[0];
  const vmRef = useRef<VirtualMachine | null>(null);
  if (!vmRef.current) {
    const prefs = loadStoredPreferences();
    vmRef.current = new VirtualMachine(
      prefs ?? initialSample.recommendedConfig,
      'GENERATIONAL'
    );
    vmRef.current.loadProgram(initialSample.code);
  }

  const [activePage, setActivePage] = useState<PageId>('overview');
  const [sourceCode, setSourceCode] = useState<string>(initialSample.code);
  const [activeProgramId, setActiveProgramId] = useState<string>(initialSample.id);
  const [parseResult, setParseResult] = useState<ParseResult>(() =>
    vmRef.current!.loadProgram(initialSample.code)
  );
  const [snapshot, setSnapshot] = useState<VMStateSnapshot>(() =>
    vmRef.current!.getSnapshot()
  );
  const [isAutoStepping, setIsAutoStepping] = useState<boolean>(false);
  const [stepDelayMs, setStepDelayMs] = useState<number>(120);
  const [selectedObjectId, setSelectedObjectId] = useState<number | null>(null);
  const [lastGcResult, setLastGcResult] = useState<GcCycleResult | null>(null);
  const [savedPrograms, setSavedPrograms] = useState<SavedCustomProgram[]>(() =>
    loadStoredPrograms()
  );
  const [comparisonResult, setComparisonResult] = useState<CollectorComparisonResult | null>(
    () => {
      const mixed = SAMPLE_PROGRAMS.find((p) => p.id === 'mixed_allocation') ?? SAMPLE_PROGRAMS[0];
      return WorkloadGenerator.compareCollectors(
        mixed.code,
        mixed.title,
        mixed.recommendedConfig
      );
    }
  );

  const syncSnapshot = useCallback(() => {
    const vm = vmRef.current!;
    const next = vm.getSnapshot();
    setSnapshot(next);
    setSelectedObjectId((prev) => {
      if (prev !== null && next.objects.some((o) => o.id === prev)) return prev;
      return next.objects[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    if (!isAutoStepping) return;
    const timer = window.setInterval(() => {
      const vm = vmRef.current!;
      const moved = vm.step();
      syncSnapshot();
      if (!moved) {
        setIsAutoStepping(false);
      }
    }, stepDelayMs);
    return () => window.clearInterval(timer);
  }, [isAutoStepping, stepDelayMs, syncSnapshot]);

  const compileSource = useCallback(
    (codeArg?: string): ParseResult => {
      setIsAutoStepping(false);
      const target = codeArg ?? sourceCode;
      const vm = vmRef.current!;
      const res = vm.loadProgram(target);
      setParseResult(res);
      setLastGcResult(null);
      syncSnapshot();
      return res;
    },
    [sourceCode, syncSnapshot]
  );

  const loadSampleProgram = useCallback(
    (programId: string) => {
      const sample = SAMPLE_PROGRAMS.find((p) => p.id === programId);
      if (!sample) return;
      setIsAutoStepping(false);
      setActiveProgramId(sample.id);
      setSourceCode(sample.code);
      const vm = vmRef.current!;
      if (sample.recommendedConfig) {
        vm.heap.reset(sample.recommendedConfig);
      }
      const res = vm.loadProgram(sample.code);
      setParseResult(res);
      setLastGcResult(null);
      syncSnapshot();
    },
    [syncSnapshot]
  );

  const stepVM = useCallback((): boolean => {
    setIsAutoStepping(false);
    const vm = vmRef.current!;
    if (vm.getSnapshot().status === 'PAUSED') {
      vm.resume();
    }
    const moved = vm.step();
    syncSnapshot();
    return moved;
  }, [syncSnapshot]);

  const runAnimated = useCallback(() => {
    const vm = vmRef.current!;
    const currentStatus = vm.getSnapshot().status;
    if (currentStatus === 'HALTED' || currentStatus === 'ERROR') {
      const res = vm.loadProgram(sourceCode);
      setParseResult(res);
      if (!res.ok) {
        syncSnapshot();
        return;
      }
    }
    vm.resume();
    setIsAutoStepping(true);
    syncSnapshot();
  }, [sourceCode, syncSnapshot]);

  const runInstant = useCallback(() => {
    setIsAutoStepping(false);
    const vm = vmRef.current!;
    const currentStatus = vm.getSnapshot().status;
    if (currentStatus === 'HALTED' || currentStatus === 'ERROR') {
      const res = vm.loadProgram(sourceCode);
      setParseResult(res);
      if (!res.ok) {
        syncSnapshot();
        return;
      }
    }
    vm.run(10000);
    syncSnapshot();
  }, [sourceCode, syncSnapshot]);

  const pauseVM = useCallback(() => {
    setIsAutoStepping(false);
    vmRef.current!.pause();
    syncSnapshot();
  }, [syncSnapshot]);

  const resumeVM = useCallback(() => {
    const vm = vmRef.current!;
    vm.resume();
    setIsAutoStepping(true);
    syncSnapshot();
  }, [syncSnapshot]);

  const stopVM = useCallback(() => {
    setIsAutoStepping(false);
    vmRef.current!.stop();
    syncSnapshot();
  }, [syncSnapshot]);

  const resetVM = useCallback(() => {
    setIsAutoStepping(false);
    const vm = vmRef.current!;
    const res = vm.loadProgram(sourceCode);
    setParseResult(res);
    setLastGcResult(null);
    syncSnapshot();
  }, [sourceCode, syncSnapshot]);

  const runMinorGC = useCallback((): GcCycleResult => {
    const res = vmRef.current!.runMinorGC();
    setLastGcResult(res);
    syncSnapshot();
    return res;
  }, [syncSnapshot]);

  const runMajorGC = useCallback((): GcCycleResult => {
    const res = vmRef.current!.runMajorGC();
    setLastGcResult(res);
    syncSnapshot();
    return res;
  }, [syncSnapshot]);

  const dropRoot = useCallback(
    (scope: 'local' | 'global' | 'stack', keyOrIndex: string | number) => {
      vmRef.current!.dropRoot(scope, keyOrIndex);
      syncSnapshot();
    },
    [syncSnapshot]
  );

  const updateHeapConfig = useCallback(
    (partial: Partial<HeapConfig>) => {
      setIsAutoStepping(false);
      const vm = vmRef.current!;
      const nextYoung = partial.youngCapacity ?? vm.heap.config.youngCapacity;
      const nextOld = partial.oldCapacity ?? vm.heap.config.oldCapacity;
      const merged: Partial<HeapConfig> = {
        ...partial,
        youngCapacity: nextYoung,
        oldCapacity: nextOld,
        totalCapacity: partial.totalCapacity ?? nextYoung + nextOld,
      };
      vm.reset(merged);
      const res = vm.loadProgram(sourceCode);
      setParseResult(res);
      setLastGcResult(null);
      try {
        localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(vm.heap.config));
      } catch {
        // Ignore storage quota errors
      }
      syncSnapshot();
    },
    [sourceCode, syncSnapshot]
  );

  const setCollectorStrategy = useCallback(
    (strategy: CollectorStrategy) => {
      setIsAutoStepping(false);
      const vm = vmRef.current!;
      vm.setStrategy(strategy);
      const res = vm.loadProgram(sourceCode);
      setParseResult(res);
      setLastGcResult(null);
      syncSnapshot();
    },
    [sourceCode, syncSnapshot]
  );

  const saveCustomProgram = useCallback((title: string, code: string) => {
    const entry: SavedCustomProgram = {
      id: `custom_${Date.now()}`,
      title: title.trim() || 'Untitled Program',
      code,
      updatedAt: Date.now(),
    };
    setSavedPrograms((prev) => {
      const next = [entry, ...prev].slice(0, 20);
      try {
        localStorage.setItem(STORAGE_PROGRAMS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const deleteCustomProgram = useCallback((id: string) => {
    setSavedPrograms((prev) => {
      const next = prev.filter((p) => p.id !== id);
      try {
        localStorage.setItem(STORAGE_PROGRAMS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const loadCustomProgram = useCallback(
    (program: SavedCustomProgram) => {
      setIsAutoStepping(false);
      setActiveProgramId(program.id);
      setSourceCode(program.code);
      const res = vmRef.current!.loadProgram(program.code);
      setParseResult(res);
      setLastGcResult(null);
      syncSnapshot();
    },
    [syncSnapshot]
  );

  const runComparison = useCallback(
    (workload?: SampleProgram, customCode?: string): CollectorComparisonResult => {
      const target = workload ?? SAMPLE_PROGRAMS.find((p) => p.id === activeProgramId) ?? SAMPLE_PROGRAMS[0];
      const code = customCode ?? target.code;
      const result = WorkloadGenerator.compareCollectors(
        code,
        workload ? workload.title : 'Active Program',
        workload?.recommendedConfig ?? vmRef.current!.heap.config
      );
      setComparisonResult(result);
      return result;
    },
    [activeProgramId]
  );

  const value = useMemo<RuntimeContextValue>(
    () => ({
      activePage,
      setActivePage,
      snapshot,
      sourceCode,
      setSourceCode,
      activeProgramId,
      parseResult,
      isAutoStepping,
      stepDelayMs,
      setStepDelayMs,
      selectedObjectId,
      setSelectedObjectId,
      lastGcResult,
      savedPrograms,
      comparisonResult,
      loadSampleProgram,
      compileSource,
      stepVM,
      runAnimated,
      runInstant,
      pauseVM,
      resumeVM,
      stopVM,
      resetVM,
      runMinorGC,
      runMajorGC,
      dropRoot,
      updateHeapConfig,
      setCollectorStrategy,
      saveCustomProgram,
      deleteCustomProgram,
      loadCustomProgram,
      runComparison,
    }),
    [
      activePage,
      snapshot,
      sourceCode,
      activeProgramId,
      parseResult,
      isAutoStepping,
      stepDelayMs,
      selectedObjectId,
      lastGcResult,
      savedPrograms,
      comparisonResult,
      loadSampleProgram,
      compileSource,
      stepVM,
      runAnimated,
      runInstant,
      pauseVM,
      resumeVM,
      stopVM,
      resetVM,
      runMinorGC,
      runMajorGC,
      dropRoot,
      updateHeapConfig,
      setCollectorStrategy,
      saveCustomProgram,
      deleteCustomProgram,
      loadCustomProgram,
      runComparison,
    ]
  );

  return <RuntimeContext.Provider value={value}>{children}</RuntimeContext.Provider>;
};

export function useRuntime(): RuntimeContextValue {
  const ctx = useContext(RuntimeContext);
  if (!ctx) {
    throw new Error('useRuntime must be used inside RuntimeProvider');
  }
  return ctx;
}
