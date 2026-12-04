import type {
  MetricSnapshot,
  RuntimeEvent,
  RuntimeEventType,
  RuntimeMetricsSummary,
  FragmentationStats,
} from '../types/runtime';

export class RuntimeMetrics {
  public allocatedObjects = 0;
  public activeObjects = 0;
  public reclaimedObjects = 0;
  public promotedObjects = 0;
  public memoryAllocated = 0;
  public memoryReclaimed = 0;
  public minorGcCount = 0;
  public majorGcCount = 0;
  public allocationFailures = 0;
  public objectsInspected = 0;
  public logicalWorkUnits = 0;

  private events: RuntimeEvent[] = [];
  private history: MetricSnapshot[] = [];
  private nextEventId = 1;

  public reset(): void {
    this.allocatedObjects = 0;
    this.activeObjects = 0;
    this.reclaimedObjects = 0;
    this.promotedObjects = 0;
    this.memoryAllocated = 0;
    this.memoryReclaimed = 0;
    this.minorGcCount = 0;
    this.majorGcCount = 0;
    this.allocationFailures = 0;
    this.objectsInspected = 0;
    this.logicalWorkUnits = 0;
    this.events = [];
    this.history = [];
    this.nextEventId = 1;
  }

  public recordEvent(
    step: number,
    type: RuntimeEventType,
    message: string,
    objectId?: number,
    details?: Record<string, string | number | boolean>
  ): RuntimeEvent {
    const event: RuntimeEvent = {
      id: this.nextEventId++,
      step,
      timestamp: Date.now(),
      type,
      message,
      objectId,
      details,
    };
    this.events.push(event);
    if (this.events.length > 500) {
      this.events.shift();
    }
    return event;
  }

  public getEvents(): RuntimeEvent[] {
    return [...this.events];
  }

  public captureSnapshot(
    step: number,
    label: string,
    frag: FragmentationStats
  ): void {
    const heapUtilizationPct =
      frag.totalCapacity > 0 ? (frag.usedMemory / frag.totalCapacity) * 100 : 0;
    const youngUtilizationPct =
      frag.youngCapacity > 0 ? (frag.youngUsed / frag.youngCapacity) * 100 : 0;
    const oldUtilizationPct =
      frag.oldCapacity > 0 ? (frag.oldUsed / frag.oldCapacity) * 100 : 0;

    const snapshot: MetricSnapshot = {
      step,
      label,
      heapUtilizationPct: Number(heapUtilizationPct.toFixed(2)),
      youngUtilizationPct: Number(youngUtilizationPct.toFixed(2)),
      oldUtilizationPct: Number(oldUtilizationPct.toFixed(2)),
      usedMemory: frag.usedMemory,
      freeMemory: frag.freeMemory,
      activeObjects: this.activeObjects,
      allocatedObjects: this.allocatedObjects,
      reclaimedObjects: this.reclaimedObjects,
      promotedObjects: this.promotedObjects,
      fragmentationPct: Number((frag.externalFragmentation * 100).toFixed(2)),
      minorGcCount: this.minorGcCount,
      majorGcCount: this.majorGcCount,
      logicalWorkUnits: this.logicalWorkUnits,
    };

    // Replace if same step & label or append
    const last = this.history[this.history.length - 1];
    if (last && last.step === step && last.label === label) {
      this.history[this.history.length - 1] = snapshot;
    } else {
      this.history.push(snapshot);
      if (this.history.length > 250) {
        this.history.shift();
      }
    }
  }

  public getHistory(): MetricSnapshot[] {
    return [...this.history];
  }

  public getSummary(frag: FragmentationStats): RuntimeMetricsSummary {
    const heapUtilizationPct =
      frag.totalCapacity > 0 ? (frag.usedMemory / frag.totalCapacity) * 100 : 0;
    const youngUtilizationPct =
      frag.youngCapacity > 0 ? (frag.youngUsed / frag.youngCapacity) * 100 : 0;
    const oldUtilizationPct =
      frag.oldCapacity > 0 ? (frag.oldUsed / frag.oldCapacity) * 100 : 0;

    return {
      allocatedObjects: this.allocatedObjects,
      activeObjects: this.activeObjects,
      reclaimedObjects: this.reclaimedObjects,
      promotedObjects: this.promotedObjects,
      memoryAllocated: this.memoryAllocated,
      memoryReclaimed: this.memoryReclaimed,
      youngUsed: frag.youngUsed,
      youngCapacity: frag.youngCapacity,
      youngUtilizationPct: Number(youngUtilizationPct.toFixed(2)),
      oldUsed: frag.oldUsed,
      oldCapacity: frag.oldCapacity,
      oldUtilizationPct: Number(oldUtilizationPct.toFixed(2)),
      totalUsed: frag.usedMemory,
      totalCapacity: frag.totalCapacity,
      heapUtilizationPct: Number(heapUtilizationPct.toFixed(2)),
      minorGcCount: this.minorGcCount,
      majorGcCount: this.majorGcCount,
      allocationFailures: this.allocationFailures,
      objectsInspected: this.objectsInspected,
      logicalWorkUnits: this.logicalWorkUnits,
      externalFragmentationPct: Number((frag.externalFragmentation * 100).toFixed(2)),
      largestFreeBlock: frag.largestContiguousFreeBlock,
      freeBlockCount: frag.freeBlockCount,
    };
  }
}
