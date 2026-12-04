import { SAMPLE_PROGRAMS } from '../data/samplePrograms';
import { VirtualMachine } from './VirtualMachine';
import type {
  CollectorComparisonResult,
  HeapConfig,
  SampleProgram,
} from '../types/runtime';

export class WorkloadGenerator {
  public static getWorkloads(): SampleProgram[] {
    return SAMPLE_PROGRAMS;
  }

  public static getWorkloadById(id: string): SampleProgram | undefined {
    return SAMPLE_PROGRAMS.find((p) => p.id === id);
  }

  /**
   * Executes the exact same bytecode program on two independently initialized
   * VirtualMachine instances:
   * 1. Generational Collector (Minor GC + Aging/Promotion + Write Barrier + Major fallback)
   * 2. Full-Heap Mark-and-Sweep Collector
   */
  public static compareCollectors(
    sourceCode: string,
    workloadName: string,
    config?: Partial<HeapConfig>
  ): CollectorComparisonResult {
    const resolvedConfig: Partial<HeapConfig> = {
      youngCapacity: config?.youngCapacity ?? 640,
      oldCapacity: config?.oldCapacity ?? 1408,
      totalCapacity:
        config?.totalCapacity ??
        (config?.youngCapacity ?? 640) + (config?.oldCapacity ?? 1408),
      promotionThreshold: config?.promotionThreshold ?? 2,
      autoGcOnPressure: true,
    };

    const genVm = new VirtualMachine(resolvedConfig, 'GENERATIONAL');
    genVm.loadProgram(sourceCode);
    genVm.run(10000);
    // Run a final minor pass if objects were dropped right before HALT
    if (genVm.heap.getAllObjects().length > 0 && genVm.heap.metrics.minorGcCount === 0) {
      genVm.runMinorGC();
    }

    const msVm = new VirtualMachine(resolvedConfig, 'MARK_SWEEP');
    msVm.loadProgram(sourceCode);
    msVm.run(10000);
    if (msVm.heap.getAllObjects().length > 0 && msVm.heap.metrics.majorGcCount === 0) {
      msVm.runMajorGC();
    }

    const genSnap = genVm.getSnapshot();
    const msSnap = msVm.getSnapshot();

    return {
      workloadName,
      instructionCount: genSnap.instructionCount,
      generational: genSnap.metrics,
      markSweep: msSnap.metrics,
      generationalHistory: genSnap.metricHistory,
      markSweepHistory: msSnap.metricHistory,
    };
  }
}
