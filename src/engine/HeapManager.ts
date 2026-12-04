import { MemoryAllocator } from './MemoryAllocator';
import { RememberedSet } from './RememberedSet';
import { RuntimeMetrics } from './RuntimeMetrics';
import type {
  FragmentationStats,
  Generation,
  HeapConfig,
  HeapObject,
  VMValue,
} from '../types/runtime';

export interface ReclaimedRecord {
  id: number;
  address: number;
  size: number;
  generation: Generation;
  age: number;
  reclaimedAtStep: number;
  byCollection: 'MINOR' | 'MAJOR';
}

export class HeapManager {
  public config: HeapConfig;
  public allocator: MemoryAllocator;
  public rememberedSet: RememberedSet;
  public metrics: RuntimeMetrics;

  private objects = new Map<number, HeapObject>();
  private reclaimedHistory: ReclaimedRecord[] = [];
  private nextObjectId = 1;
  private allocationOrder = 1;

  constructor(config?: Partial<HeapConfig>) {
    const youngCapacity = config?.youngCapacity ?? 768;
    const oldCapacity = config?.oldCapacity ?? 1280;
    const totalCapacity = config?.totalCapacity ?? youngCapacity + oldCapacity;

    this.config = {
      totalCapacity,
      youngCapacity,
      oldCapacity,
      promotionThreshold: config?.promotionThreshold ?? 3,
      autoGcOnPressure: config?.autoGcOnPressure ?? true,
    };

    this.allocator = new MemoryAllocator(this.config.totalCapacity);
    this.rememberedSet = new RememberedSet();
    this.metrics = new RuntimeMetrics();
  }

  public reset(config?: Partial<HeapConfig>): void {
    if (config) {
      const youngCapacity = config.youngCapacity ?? this.config.youngCapacity;
      const oldCapacity = config.oldCapacity ?? this.config.oldCapacity;
      const totalCapacity = config.totalCapacity ?? youngCapacity + oldCapacity;
      this.config = {
        totalCapacity,
        youngCapacity,
        oldCapacity,
        promotionThreshold: config.promotionThreshold ?? this.config.promotionThreshold,
        autoGcOnPressure: config.autoGcOnPressure ?? this.config.autoGcOnPressure,
      };
    }
    this.allocator = new MemoryAllocator(this.config.totalCapacity);
    this.rememberedSet.clear();
    this.metrics.reset();
    this.objects.clear();
    this.reclaimedHistory = [];
    this.nextObjectId = 1;
    this.allocationOrder = 1;
  }

  public updateConfig(partial: Partial<HeapConfig>): void {
    const nextYoung = partial.youngCapacity ?? this.config.youngCapacity;
    const nextOld = partial.oldCapacity ?? this.config.oldCapacity;
    const nextTotal =
      partial.totalCapacity !== undefined
        ? partial.totalCapacity
        : nextYoung + nextOld;

    this.config = {
      ...this.config,
      ...partial,
      youngCapacity: nextYoung,
      oldCapacity: nextOld,
      totalCapacity: nextTotal,
    };
  }

  public getObject(id: number): HeapObject | undefined {
    return this.objects.get(id);
  }

  public getAllObjects(): HeapObject[] {
    return Array.from(this.objects.values()).sort((a, b) => a.id - b.id);
  }

  public getReclaimedHistory(): ReclaimedRecord[] {
    return [...this.reclaimedHistory];
  }

  public getGenerationUsed(generation: Generation): number {
    let sum = 0;
    for (const obj of this.objects.values()) {
      if (obj.generation === generation) {
        sum += obj.size;
      }
    }
    return sum;
  }

  public canAllocateInGeneration(size: number, generation: Generation): {
    ok: boolean;
    reason?: string;
  } {
    if (!Number.isInteger(size) || size <= 0) {
      return { ok: false, reason: `Invalid allocation size: ${size}` };
    }

    const totalUsed = this.allocator.getUsedMemory();
    if (totalUsed + size > this.config.totalCapacity) {
      return {
        ok: false,
        reason: `Heap capacity exceeded (${totalUsed + size}B > ${this.config.totalCapacity}B)`,
      };
    }

    if (generation === 'YOUNG') {
      const youngUsed = this.getGenerationUsed('YOUNG');
      if (youngUsed + size > this.config.youngCapacity) {
        return {
          ok: false,
          reason: `Young generation capacity exceeded (${youngUsed + size}B > ${this.config.youngCapacity}B)`,
        };
      }
    } else {
      const oldUsed = this.getGenerationUsed('OLD');
      if (oldUsed + size > this.config.oldCapacity) {
        return {
          ok: false,
          reason: `Old generation capacity exceeded (${oldUsed + size}B > ${this.config.oldCapacity}B)`,
        };
      }
    }

    if (!this.allocator.canAllocate(size)) {
      const largest = this.allocator.getLargestContiguousFreeBlock();
      return {
        ok: false,
        reason: `No contiguous free block >= ${size}B (largest free block: ${largest}B)`,
      };
    }

    return { ok: true };
  }

  public allocate(
    size: number,
    step: number,
    generation: Generation = 'YOUNG'
  ): { ok: true; object: HeapObject } | { ok: false; reason: string } {
    const check = this.canAllocateInGeneration(size, generation);
    if (!check.ok) {
      return { ok: false, reason: check.reason ?? 'Allocation failed' };
    }

    const id = this.nextObjectId++;
    const placement = this.allocator.allocate(size, id, generation);
    if (!placement) {
      this.nextObjectId--;
      return {
        ok: false,
        reason: `First-fit allocator failed to reserve ${size}B`,
      };
    }

    const obj: HeapObject = {
      id,
      address: placement.startAddress,
      virtualAddress: placement.virtualAddress,
      size,
      generation,
      age: 0,
      fields: {},
      references: [],
      reachable: true,
      lastAction: 'ALLOCATED',
      allocationOrder: this.allocationOrder++,
      createdAtStep: step,
    };

    this.objects.set(id, obj);
    this.metrics.allocatedObjects++;
    this.metrics.activeObjects = this.objects.size;
    this.metrics.memoryAllocated += size;

    this.metrics.recordEvent(
      step,
      'ALLOCATION',
      `Allocated obj#${id} (${size}B) at 0x${placement.virtualAddress.toString(16)} [${generation}]`,
      id,
      { size, address: placement.startAddress, generation }
    );

    return { ok: true, object: obj };
  }

  public setField(
    parentId: number,
    fieldName: string,
    value: VMValue,
    step: number
  ): { ok: true } | { ok: false; reason: string } {
    const parent = this.objects.get(parentId);
    if (!parent) {
      return { ok: false, reason: `Invalid object reference: obj#${parentId} does not exist or was reclaimed` };
    }

    if (value.kind === 'ref' && !this.objects.has(value.objectId)) {
      return {
        ok: false,
        reason: `Cannot store dangling reference obj#${value.objectId} into obj#${parentId}.${fieldName}`,
      };
    }

    parent.fields[fieldName] = value;
    this.recomputeReferences(parent);

    if (value.kind === 'ref') {
      this.metrics.recordEvent(
        step,
        'REFERENCE_CREATED',
        `obj#${parent.id}.${fieldName} -> obj#${value.objectId}`,
        parent.id,
        { targetId: value.objectId, field: fieldName }
      );
    }

    // Write barrier: track old-to-young references in remembered set
    if (parent.generation === 'OLD') {
      this.refreshWriteBarrierForOldObject(parent, step);
    }

    return { ok: true };
  }

  public getField(
    objectId: number,
    fieldName: string
  ): { ok: true; value: VMValue } | { ok: false; reason: string } {
    const obj = this.objects.get(objectId);
    if (!obj) {
      return { ok: false, reason: `Invalid object reference: obj#${objectId} does not exist or was reclaimed` };
    }
    const val = obj.fields[fieldName];
    return { ok: true, value: val ?? { kind: 'null' } };
  }

  public promoteObject(objectId: number, step: number): boolean {
    const obj = this.objects.get(objectId);
    if (!obj || obj.generation === 'OLD') {
      return false;
    }

    const oldUsed = this.getGenerationUsed('OLD');
    if (oldUsed + obj.size > this.config.oldCapacity) {
      this.metrics.recordEvent(
        step,
        'ALLOCATION_FAILURE',
        `Promotion deferred for obj#${obj.id} (${obj.size}B): Old generation full (${oldUsed}/${this.config.oldCapacity}B)`,
        obj.id
      );
      return false;
    }

    obj.generation = 'OLD';
    obj.lastAction = 'PROMOTED';
    this.allocator.updateBlockGeneration(obj.id, 'OLD');
    this.metrics.promotedObjects++;

    this.metrics.recordEvent(
      step,
      'PROMOTION',
      `Promoted obj#${obj.id} (${obj.size}B, age ${obj.age}) from YOUNG to OLD`,
      obj.id,
      { size: obj.size, age: obj.age }
    );

    // If newly promoted old object already points to young objects, register in remembered set
    this.refreshWriteBarrierForOldObject(obj, step);

    return true;
  }

  public reclaimObject(
    objectId: number,
    step: number,
    byCollection: 'MINOR' | 'MAJOR'
  ): number {
    const obj = this.objects.get(objectId);
    if (!obj) return 0;

    this.objects.delete(objectId);
    this.rememberedSet.remove(objectId);
    this.allocator.free(objectId);

    this.metrics.reclaimedObjects++;
    this.metrics.activeObjects = this.objects.size;
    this.metrics.memoryReclaimed += obj.size;

    this.reclaimedHistory.push({
      id: obj.id,
      address: obj.virtualAddress,
      size: obj.size,
      generation: obj.generation,
      age: obj.age,
      reclaimedAtStep: step,
      byCollection,
    });
    if (this.reclaimedHistory.length > 200) {
      this.reclaimedHistory.shift();
    }

    this.metrics.recordEvent(
      step,
      'RECLAMATION',
      `Reclaimed obj#${obj.id} (${obj.size}B, ${obj.generation}, age ${obj.age}) via ${byCollection} GC`,
      obj.id,
      { size: obj.size, generation: obj.generation, byCollection }
    );

    return obj.size;
  }

  public resetTransientStates(): void {
    for (const obj of this.objects.values()) {
      obj.lastAction = 'NORMAL';
    }
  }

  public refreshWriteBarrierForOldObject(oldObj: HeapObject, step?: number): void {
    if (oldObj.generation !== 'OLD') return;

    const pointsToYoung = oldObj.references.some((refId) => {
      const target = this.objects.get(refId);
      return target !== undefined && target.generation === 'YOUNG';
    });

    if (pointsToYoung) {
      const added = this.rememberedSet.add(oldObj.id);
      if (added && step !== undefined) {
        this.metrics.recordEvent(
          step,
          'WRITE_BARRIER',
          `Write barrier recorded OLD obj#${oldObj.id} in remembered set`,
          oldObj.id
        );
      }
    } else {
      this.rememberedSet.remove(oldObj.id);
    }
  }

  public pruneRememberedSet(): void {
    for (const oldId of this.rememberedSet.getEntries()) {
      const oldObj = this.objects.get(oldId);
      if (!oldObj || oldObj.generation !== 'OLD') {
        this.rememberedSet.remove(oldId);
        continue;
      }
      this.refreshWriteBarrierForOldObject(oldObj);
    }
  }

  private recomputeReferences(obj: HeapObject): void {
    const refs = new Set<number>();
    for (const val of Object.values(obj.fields)) {
      if (val.kind === 'ref') {
        refs.add(val.objectId);
      }
    }
    obj.references = Array.from(refs).sort((a, b) => a - b);
  }

  public getFragmentationStats(): FragmentationStats {
    const blocks = this.allocator.getBlocks();
    const usedMemory = this.allocator.getUsedMemory();
    const freeMemory = this.allocator.getFreeMemory();
    const freeBlocks = blocks.filter((b) => !b.allocated);
    const allocatedBlocks = blocks.filter((b) => b.allocated);

    return {
      totalCapacity: this.config.totalCapacity,
      usedMemory,
      freeMemory,
      youngUsed: this.getGenerationUsed('YOUNG'),
      youngCapacity: this.config.youngCapacity,
      oldUsed: this.getGenerationUsed('OLD'),
      oldCapacity: this.config.oldCapacity,
      largestContiguousFreeBlock: this.allocator.getLargestContiguousFreeBlock(),
      freeBlockCount: freeBlocks.length,
      allocatedBlockCount: allocatedBlocks.length,
      externalFragmentation: this.allocator.getExternalFragmentation(),
    };
  }
}
