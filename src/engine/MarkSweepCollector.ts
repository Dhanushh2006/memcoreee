import type { HeapManager } from './HeapManager';
import type { GcCycleResult } from '../types/runtime';

/**
 * Full-Heap Mark-and-Sweep Garbage Collector:
 * - Scans all roots (stack, locals, globals).
 * - Traverses the complete object graph across both Young and Old generations.
 * - Sweeps all unreachable objects across the entire heap.
 * - Coalesces adjacent free blocks and updates remembered set consistency.
 */
export class MarkSweepCollector {
  public runMajorGC(heap: HeapManager, roots: number[], step: number): GcCycleResult {
    heap.resetTransientStates();

    let inspectedCount = 0;
    let logicalWorkUnits = Math.max(1, roots.length);

    const allObjects = heap.getAllObjects();
    for (const obj of allObjects) {
      obj.reachable = false;
    }

    const visited = new Set<number>();
    const queue: number[] = [];

    // 1. Seed mark queue from all roots
    for (const rootId of roots) {
      const obj = heap.getObject(rootId);
      if (!obj) continue;
      if (!visited.has(obj.id)) {
        visited.add(obj.id);
        queue.push(obj.id);
      }
    }

    // 2. Full-heap mark traversal
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const current = heap.getObject(currentId);
      if (!current) continue;

      inspectedCount++;
      logicalWorkUnits++;
      current.reachable = true;

      for (const refId of current.references) {
        const target = heap.getObject(refId);
        if (target && !visited.has(target.id)) {
          visited.add(target.id);
          queue.push(target.id);
        }
      }
    }

    // 3. Sweep phase across entire heap
    const reclaimedIds: number[] = [];
    let reclaimedBytes = 0;
    const survivedIds: number[] = [];

    for (const obj of allObjects) {
      logicalWorkUnits++;
      if (!visited.has(obj.id)) {
        reclaimedBytes += heap.reclaimObject(obj.id, step, 'MAJOR');
        reclaimedIds.push(obj.id);
      } else {
        obj.lastAction = 'SURVIVED';
        survivedIds.push(obj.id);
      }
    }

    // 4. Coalesce adjacent free blocks and prune remembered set
    const merges = heap.allocator.coalesceAll();
    if (merges > 0) {
      logicalWorkUnits += merges;
    }
    heap.pruneRememberedSet();

    // 5. Update cumulative metrics & record event
    heap.metrics.majorGcCount++;
    heap.metrics.objectsInspected += inspectedCount;
    heap.metrics.logicalWorkUnits += logicalWorkUnits;

    heap.metrics.recordEvent(
      step,
      'MAJOR_GC',
      `Major GC (Full Mark-Sweep): inspected ${inspectedCount} objs, reclaimed ${reclaimedIds.length} (${reclaimedBytes}B), survived ${survivedIds.length}`,
      undefined,
      {
        inspectedCount,
        reclaimedCount: reclaimedIds.length,
        reclaimedBytes,
        survivedCount: survivedIds.length,
        logicalWorkUnits,
      }
    );

    heap.metrics.captureSnapshot(step, `Major GC #${heap.metrics.majorGcCount}`, heap.getFragmentationStats());

    return {
      type: 'MAJOR',
      inspectedCount,
      reclaimedIds,
      reclaimedBytes,
      promotedIds: [],
      survivedIds,
      rememberedSetCount: heap.rememberedSet.size(),
      logicalWorkUnits,
    };
  }
}
