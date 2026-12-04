import { describe, expect, it } from 'vitest';
import { VirtualMachine } from '../VirtualMachine';
import { BytecodeParser } from '../BytecodeParser';
import { WorkloadGenerator } from '../WorkloadGenerator';
import { SAMPLE_PROGRAMS } from '../../data/samplePrograms';

describe('MEMCORE Bytecode VM & Generational GC Engine', () => {
  it('1. Bytecode allocation creates actual heap objects in Young generation', () => {
    const vm = new VirtualMachine({ youngCapacity: 512, oldCapacity: 1024, totalCapacity: 1536 });
    vm.loadProgram(`
      ALLOC 64
      STORE a
      ALLOC 128
      STORE b
      HALT
    `);
    const res = vm.run();
    expect(res.status).toBe('HALTED');

    const snap = vm.getSnapshot();
    expect(snap.objects).toHaveLength(2);
    expect(snap.objects[0].size).toBe(64);
    expect(snap.objects[0].generation).toBe('YOUNG');
    expect(snap.objects[1].size).toBe(128);
    expect(snap.metrics.youngUsed).toBe(192);
    expect(snap.metrics.allocatedObjects).toBe(2);
  });

  it('2. Object reference creation updates object fields and reference graph', () => {
    const vm = new VirtualMachine();
    vm.loadProgram(`
      ALLOC 64
      DUP
      ALLOC 32
      SET_FIELD child
      STORE parent
      LOAD parent
      GET_FIELD child
      STORE childRef
      HALT
    `);
    vm.run();
    const snap = vm.getSnapshot();
    expect(snap.objects).toHaveLength(2);
    const parent = snap.objects.find((o) => o.id === 1)!;
    const child = snap.objects.find((o) => o.id === 2)!;
    expect(parent.references).toEqual([child.id]);
    expect(parent.fields.child).toEqual({ kind: 'ref', objectId: child.id });
    expect(snap.locals.childRef).toEqual({ kind: 'ref', objectId: child.id });
  });

  it('3. Root tracking collects roots across stack, locals, and globals', () => {
    const vm = new VirtualMachine();
    vm.loadProgram(`
      ALLOC 32
      STORE localObj
      ALLOC 32
      GSTORE @globalObj
      ALLOC 32
      HALT
    `);
    vm.run();
    const roots = vm.getRootObjectIds();
    expect(roots).toEqual([1, 2, 3]);
  });

  it('4. Reachable objects survive Minor GC (direct and transitive)', () => {
    const vm = new VirtualMachine({ promotionThreshold: 3 });
    vm.loadProgram(`
      ALLOC 64
      DUP
      ALLOC 48
      SET_FIELD child
      STORE root
      HALT
    `);
    vm.run();
    const gcRes = vm.runMinorGC();
    expect(gcRes.reclaimedIds).toEqual([]);
    expect(gcRes.survivedIds).toEqual([1, 2]);
    expect(vm.getSnapshot().objects).toHaveLength(2);
  });

  it('5. Unreachable young objects are reclaimed by Minor GC', () => {
    const vm = new VirtualMachine();
    vm.loadProgram(`
      ALLOC 64
      STORE keep
      ALLOC 96
      POP
      ALLOC 128
      STORE temp
      DROP_REF temp
      HALT
    `);
    vm.run();
    expect(vm.getSnapshot().objects).toHaveLength(3);

    const gcRes = vm.runMinorGC();
    expect(gcRes.reclaimedIds).toEqual([2, 3]);
    expect(gcRes.reclaimedBytes).toBe(224);
    expect(vm.getSnapshot().objects.map((o) => o.id)).toEqual([1]);
  });

  it('6 & 7. Object aging increments on survival and promotes at threshold', () => {
    const vm = new VirtualMachine({
      youngCapacity: 512,
      oldCapacity: 1024,
      totalCapacity: 1536,
      promotionThreshold: 3,
    });
    vm.loadProgram(`
      ALLOC 128
      STORE persistent
      HALT
    `);
    vm.run();

    vm.runMinorGC(); // age 1
    expect(vm.getSnapshot().objects[0].age).toBe(1);
    expect(vm.getSnapshot().objects[0].generation).toBe('YOUNG');

    vm.runMinorGC(); // age 2
    expect(vm.getSnapshot().objects[0].age).toBe(2);
    expect(vm.getSnapshot().objects[0].generation).toBe('YOUNG');

    const gc3 = vm.runMinorGC(); // age 3 -> promoted
    expect(gc3.promotedIds).toEqual([1]);
    const obj = vm.getSnapshot().objects[0];
    expect(obj.age).toBe(3);
    expect(obj.generation).toBe('OLD');
    expect(obj.lastAction).toBe('PROMOTED');
  });

  it('8 (CRITICAL TEST). Old-to-young references survive Minor GC via RememberedSet and reclaim once reference removed', () => {
    const vm = new VirtualMachine({
      youngCapacity: 512,
      oldCapacity: 1024,
      totalCapacity: 1536,
      promotionThreshold: 2,
      autoGcOnPressure: false,
    });

    // Step 1: Allocate obj#1 and promote it to OLD generation
    vm.loadProgram(`
      ALLOC 128
      STORE oldHolder
      HALT
    `);
    vm.run();
    vm.runMinorGC(); // age 1
    vm.runMinorGC(); // age 2 -> promoted to OLD

    expect(vm.heap.getObject(1)?.generation).toBe('OLD');

    // Step 2: Allocate young obj#2, wire oldHolder.child = youngObj, then DROP_REF youngRoot
    // Execute instructions directly on existing VM state via helper sequence:
    const part2 = BytecodeParser.parse(`
      ALLOC 64
      STORE tempYoung
      LOAD oldHolder
      LOAD tempYoung
      SET_FIELD child
      DROP_REF tempYoung
      HALT
    `);
    expect(part2.ok).toBe(true);

    // Append and step through part2 manually using VM's load/step or single continuous program:
    const fullVm = new VirtualMachine({
      youngCapacity: 512,
      oldCapacity: 1024,
      totalCapacity: 1536,
      promotionThreshold: 2,
      autoGcOnPressure: true,
    });

    fullVm.loadProgram(`
      ALLOC 128
      GSTORE @oldHolder
      ; Trigger 2 minor GCs via transient churn so @oldHolder promotes to OLD
      ALLOC 256
      POP
      ALLOC 256
      POP
      ALLOC 256
      POP
      ; Now @oldHolder (obj#1) is OLD. Allocate young obj#5 and attach to @oldHolder.child
      ALLOC 64
      STORE tempYoung
      GLOAD @oldHolder
      LOAD tempYoung
      SET_FIELD child
      ; Remove all direct roots to the young object!
      DROP_REF tempYoung
      HALT
    `);

    const runRes = fullVm.run();
    expect(runRes.status).toBe('HALTED');

    const oldObj = fullVm.heap.getObject(1)!;
    expect(oldObj.generation).toBe('OLD');
    const youngChildId = oldObj.references[0];
    expect(youngChildId).toBeDefined();
    expect(fullVm.heap.getObject(youngChildId)?.generation).toBe('YOUNG');

    // RememberedSet MUST contain oldObj.id
    expect(fullVm.heap.rememberedSet.has(oldObj.id)).toBe(true);
    // Verify no direct root points to youngChildId
    expect(fullVm.getRootObjectIds()).toEqual([oldObj.id]);

    // Run Minor GC: youngChild MUST SURVIVE via RememberedSet
    const minor1 = fullVm.runMinorGC();
    expect(minor1.reclaimedIds).not.toContain(youngChildId);
    expect(fullVm.heap.getObject(youngChildId)).toBeDefined();

    // Now remove the old-to-young reference via write barrier (overwrite field with 0)
    const clearRes = fullVm.heap.setField(oldObj.id, 'child', { kind: 'num', value: 0 }, 999);
    expect(clearRes.ok).toBe(true);
    expect(fullVm.heap.rememberedSet.has(oldObj.id)).toBe(false);

    // Run Minor GC again: youngChild MUST now be RECLAIMED!
    const minor2 = fullVm.runMinorGC();
    expect(minor2.reclaimedIds).toContain(youngChildId);
    expect(fullVm.heap.getObject(youngChildId)).toBeUndefined();
  });

  it('9. Unreachable old objects are NOT reclaimed by Minor GC, but ARE reclaimed by Major GC', () => {
    const vm = new VirtualMachine({ promotionThreshold: 1 });
    vm.loadProgram(`
      ALLOC 128
      STORE oldObj
      HALT
    `);
    vm.run();
    vm.runMinorGC(); // promotes obj#1 to OLD
    expect(vm.heap.getObject(1)?.generation).toBe('OLD');

    vm.dropRoot('local', 'oldObj');

    const minorRes = vm.runMinorGC();
    expect(minorRes.reclaimedIds).toEqual([]);
    expect(vm.heap.getObject(1)).toBeDefined();

    const majorRes = vm.runMajorGC();
    expect(majorRes.reclaimedIds).toEqual([1]);
    expect(vm.heap.getObject(1)).toBeUndefined();
  });

  it('10. Free block coalescing merges adjacent reclaimed blocks', () => {
    const vm = new VirtualMachine({
      youngCapacity: 1024,
      oldCapacity: 1024,
      totalCapacity: 2048,
    });
    vm.loadProgram(`
      ALLOC 128
      STORE a
      ALLOC 128
      STORE b
      ALLOC 128
      STORE c
      DROP_REF a
      DROP_REF b
      HALT
    `);
    vm.run();
    vm.runMinorGC();

    const snap = vm.getSnapshot();
    // Blocks should be: [0..255 FREE (coalesced 256B), 256..383 ALLOC(c), 384..2047 FREE (1664B)]
    expect(snap.blocks).toHaveLength(3);
    expect(snap.blocks[0].allocated).toBe(false);
    expect(snap.blocks[0].size).toBe(256);
    expect(snap.blocks[1].allocated).toBe(true);
    expect(snap.blocks[1].objectId).toBe(3);
    expect(snap.blocks[2].allocated).toBe(false);
    expect(snap.blocks[2].size).toBe(1664);

    // Fragmentation = 1 - (1664 / 1920) = 0.1333...
    expect(snap.fragmentation.externalFragmentation).toBeCloseTo(1 - 1664 / 1920, 4);
  });

  it('11. Heap capacity enforcement refuses allocation beyond configured limits', () => {
    const vm = new VirtualMachine({
      youngCapacity: 256,
      oldCapacity: 256,
      totalCapacity: 512,
      autoGcOnPressure: false,
    });
    vm.loadProgram(`
      ALLOC 200
      STORE a
      ALLOC 100
      STORE b
      HALT
    `);
    const res = vm.run();
    expect(res.status).toBe('ERROR');
    expect(vm.getSnapshot().errorMessage).toContain('Young generation capacity exceeded');
    expect(vm.getSnapshot().metrics.allocationFailures).toBe(1);
  });

  it('12. Invalid instruction, stack underflow, and division by zero are handled safely', () => {
    const badSyntax = BytecodeParser.parse(`
      PUSH 10
      BAD_OP 5
    `);
    expect(badSyntax.ok).toBe(false);
    expect(badSyntax.errors[0].message).toContain("Unknown instruction 'BAD_OP'");

    const vm = new VirtualMachine();
    vm.loadProgram(`POP`);
    const underflowRes = vm.run();
    expect(underflowRes.status).toBe('ERROR');
    expect(vm.getSnapshot().errorMessage).toContain('Stack underflow');

    vm.loadProgram(`
      PUSH 10
      PUSH 0
      DIV
    `);
    const divZeroRes = vm.run();
    expect(divZeroRes.status).toBe('ERROR');
    expect(vm.getSnapshot().errorMessage).toContain('Division by zero');
  });

  it('13. All sample programs parse cleanly and execute without unexpected errors', () => {
    for (const prog of SAMPLE_PROGRAMS) {
      const parsed = BytecodeParser.parse(prog.code);
      expect(parsed.ok).toBe(true);
      const vm = new VirtualMachine(prog.recommendedConfig, 'GENERATIONAL');
      vm.loadProgram(prog.code);
      const res = vm.run();
      if (prog.id === 'memory_pressure') {
        expect(res.status).toBe('ERROR');
        expect(vm.getSnapshot().metrics.allocationFailures).toBeGreaterThan(0);
      } else {
        expect(res.status).toBe('HALTED');
      }
    }
  });

  it('14. Generational vs Full-Heap Mark-Sweep comparison runs identical workloads', () => {
    const mixed = SAMPLE_PROGRAMS.find((p) => p.id === 'mixed_allocation')!;
    const comparison = WorkloadGenerator.compareCollectors(
      mixed.code,
      mixed.title,
      mixed.recommendedConfig
    );
    expect(comparison.generational.allocatedObjects).toBe(comparison.markSweep.allocatedObjects);
    expect(comparison.generational.minorGcCount).toBeGreaterThan(0);
    expect(comparison.markSweep.majorGcCount).toBeGreaterThan(0);
    expect(comparison.generational.logicalWorkUnits).toBeGreaterThan(0);
    expect(comparison.markSweep.logicalWorkUnits).toBeGreaterThan(0);
  });
});
