import type { HeapManager } from './HeapManager';
import type { GcCycleResult } from '../types/runtime';

/**
 * Generational Minor Garbage Collector:
 * - Scans roots (stack, locals, globals) for Young references.
 * - Inspects RememberedSet entries for Old-to-Young references without scanning the whole Old generation.
 * - Traverses reachable Young object graph via BFS.
 * - Reclaims unreachable Young objects and coalesces freed memory blocks.
 * - Increments age of surviving Young objects and promotes those reaching promotionThreshold.
 */
export class GenerationalCollector {
  public runMinorGC(heap: HeapManager, roots: number[], step: number): GcCycleResult {
    heap.resetTransientStates();

    let inspectedCount = 0;
    let logicalWorkUnits = Math.max(1, roots.length);

    const visitedYoung = new Set<number>();
    const queue: number[] = [];

    // 1. Identify direct young roots from stack, locals, and globals
    for (const rootId of roots) {
      const obj = heap.getObject(rootId);
      if (!obj) continue;
      inspectedCount++;
      logicalWorkUnits++;
      if (obj.generation === 'YOUNG' && !visitedYoung.has(obj.id)) {
        visitedYoung.add(obj.id);
        queue.push(obj.id);
      }
    }

    // 2. Inspect remembered set (old-generation objects known to reference young objects)
    const rememberedEntries = heap.rememberedSet.getEntries();
    for (const oldId of rememberedEntries) {
      const oldObj = heap.getObject(oldId);
      if (!oldObj || oldObj.generation !== 'OLD') {
        heap.rememberedSet.remove(oldId);
        continue;
      }
      inspectedCount++;
      logicalWorkUnits++;

      for (const childId of oldObj.references) {
        const child = heap.getObject(childId);
        if (child && child.generation === 'YOUNG' && !visitedYoung.has(child.id)) {
          visitedYoung.add(child.id);
          queue.push(child.id);
        }
      }
    }

    // 3. Traverse reachable young object graph
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const current = heap.getObject(currentId);
      if (!current) continue;

      current.reachable = true;

      for (const refId of current.references) {
        const target = heap.getObject(refId);
        if (target && target.generation === 'YOUNG' && !visitedYoung.has(target.id)) {
          inspectedCount++;
          logicalWorkUnits++;
          visitedYoung.add(target.id);
          queue.push(target.id);
        }
      }
    }

    // 4. Sweep young generation: reclaim unreachable, age survivors, promote aged objects
    const youngObjects = heap
      .getAllObjects()
      .filter((obj) => obj.generation === 'YOUNG');

    const reclaimedIds: number[] = [];
    let reclaimedBytes = 0;
    const promotedIds: number[] = [];
    const survivedIds: number[] = [];

    for (const obj of youngObjects) {
      logicalWorkUnits++;
      if (!visitedYoung.has(obj.id)) {
        obj.reachable = false;
        reclaimedBytes += heap.reclaimObject(obj.id, step, 'MINOR');
        reclaimedIds.push(obj.id);
      } else {
        obj.reachable = true;
        obj.age += 1;
        if (obj.age >= heap.config.promotionThreshold) {
          const promoted = heap.promoteObject(obj.id, step);
          if (promoted) {
            promotedIds.push(obj.id);
            logicalWorkUnits += 2;
          } else {
            obj.lastAction = 'SURVIVED';
            survivedIds.push(obj.id);
          }
        } else {
          obj.lastAction = 'SURVIVED';
          survivedIds.push(obj.id);
        }
      }
    }

    // 5. Coalesce free blocks and prune stale remembered set entries
    const merges = heap.allocator.coalesceAll();
    if (merges > 0) {
      logicalWorkUnits += merges;
    }
    heap.pruneRememberedSet();

    // 6. Update cumulative metrics & record event
    heap.metrics.minorGcCount++;
    heap.metrics.objectsInspected += inspectedCount;
    heap.metrics.logicalWorkUnits += logicalWorkUnits;

    heap.metrics.recordEvent(
      step,
      'MINOR_GC',
      `Minor GC: inspected ${inspectedCount} objs, reclaimed ${reclaimedIds.length} (${reclaimedBytes}B), survived ${survivedIds.length}, promoted ${promotedIds.length}`,
      undefined,
      {
        inspectedCount,
        reclaimedCount: reclaimedIds.length,
        reclaimedBytes,
        promotedCount: promotedIds.length,
        survivedCount: survivedIds.length,
        logicalWorkUnits,
      }
    );

    heap.metrics.captureSnapshot(step, `Minor GC #${heap.metrics.minorGcCount}`, heap.getFragmentationStats());

    return {
      type: 'MINOR',
      inspectedCount,
      reclaimedIds,
      reclaimedBytes,
      promotedIds,
      survivedIds,
      rememberedSetCount: heap.rememberedSet.size(),
      logicalWorkUnits,
    };
  }
}
