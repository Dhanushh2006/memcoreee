# MEMCORE — Edge Runtime & Memory Intelligence Lab

**Smarter Memory. Predictable Execution.**

MEMCORE is a browser-based bytecode virtual machine featuring multi-generational automatic garbage collection, a remembered-set write barrier, a first-fit free-list memory allocator, and a live heap visualizer.

---

## 1. Problem Statement

Industrial controllers, automotive infotainment units, and financial trading gateways run mission-critical applications on memory-constrained hardware where developers rely on automatic memory management to avoid memory-safety vulnerabilities. However, naive full-heap garbage collectors periodically freeze execution to scan every object in memory, causing noticeable stutters or missed real-time deadlines. Treating short-lived temporary objects and long-lived application state identically amplifies collection overhead and external heap fragmentation.

## 2. Solution

MEMCORE implements a deterministic TypeScript bytecode runtime paired with a two-generation simulated heap (`YOUNG` and `OLD` generations):

- Short-lived allocations enter the **Young Generation** and are collected rapidly via **Minor GC** using root scanning plus a **Remembered Set** populated by a **Write Barrier**.
- Surviving Young objects increment their survival age and promote to the **Old Generation** upon reaching the configured promotion threshold.
- Full-heap **Major GC** performs mark-and-sweep across both generations and coalesces adjacent free memory blocks.
- Live visualizers and profilers reflect actual engine state—memory block addresses, fragmentation ratios, object graphs, and collection events.

## 3. Architecture

The simulation engine is completely decoupled from React UI components:

- `src/engine/BytecodeParser.ts` — Lexical scanner, label resolver, and operand validator.
- `src/engine/VirtualMachine.ts` — Stack-based bytecode interpreter (`pc`, operand stack, locals, globals, execution status, and auto-GC pressure hooks).
- `src/engine/MemoryAllocator.ts` — First-fit free-list allocator with block splitting, coalescing, and external fragmentation math.
- `src/engine/RememberedSet.ts` — Tracks Old-generation objects holding references to Young-generation objects.
- `src/engine/HeapManager.ts` — Enforces generation capacities, manages object metadata, fires write barriers, and handles promotion/reclamation.
- `src/engine/GenerationalCollector.ts` — Minor GC (root + remembered set traversal, Young sweep, aging, promotion).
- `src/engine/MarkSweepCollector.ts` — Major GC (full-heap mark-and-sweep + coalescing).
- `src/engine/RuntimeMetrics.ts` — Event log and step-by-step metric snapshot capture.
- `src/engine/WorkloadGenerator.ts` — Dual-VM comparison runner (Generational vs Full-Heap Mark-and-Sweep).

## 4. Bytecode Instructions

| Instruction | Operands | Stack Effect | Description |
| :--- | :--- | :--- | :--- |
| `PUSH` | `number \| null` | `-> [val]` | Push numeric literal or `null` onto operand stack |
| `POP` | — | `[val] ->` | Discard top stack value |
| `DUP` | — | `[a] -> [a, a]` | Duplicate top stack value |
| `ADD` / `SUB` / `MUL` / `DIV` | — | `[a, b] -> [res]` | Arithmetic on numeric stack operands (guards divide-by-zero) |
| `ALLOC` | `bytes (>0)` | `-> [ref]` | Allocate heap object in Young generation (or Old in Mark-Sweep mode) |
| `STORE` / `GSTORE` | `slot` | `[val] ->` | Store top value into local slot (or `@global` / global table) |
| `LOAD` / `GLOAD` | `slot` | `-> [val]` | Push value from local or global slot onto stack |
| `SET_FIELD` | `field` | `[objRef, val] ->` | Mutate object field, update reference graph, and invoke write barrier |
| `GET_FIELD` | `field` | `[objRef] -> [val]` | Read object field onto operand stack |
| `DROP_REF` | `slot` | `—` | Clear local or global root reference |
| `JUMP` | `label \| index` | `—` | Unconditional branch |
| `JUMP_IF_ZERO` | `label \| index` | `[cond] ->` | Pop top value and branch if `0` or `null` |
| `PRINT` | — | `[val] ->` | Pop top value and print to VM console |
| `HALT` | — | `—` | Stop VM execution cleanly |

## 5. Heap Model & Allocation Strategy

- **Two Generations**: `YOUNG` and `OLD` with independently configurable byte capacities (`youngCapacity`, `oldCapacity`, `totalCapacity`) and `promotionThreshold`.
- **First-Fit Free-List Allocator**: Maintains sorted contiguous memory blocks over `[0, totalCapacity)` mapped to virtual addresses starting at `0x10000`. Allocations claim the first free block `>= size` and split remainders.
- **Strict Capacity Enforcement**: Allocations fail cleanly (recording `ALLOCATION_FAILURE`) if generation capacity, total capacity, or contiguous free block size is exceeded (after optional auto-GC if enabled).

## 6. Minor GC, Promotion, Write Barrier & Remembered Set

1. **Write Barrier**: On `SET_FIELD` (and during object promotion), if an `OLD` object references a `YOUNG` object, the parent ID is recorded in `RememberedSet`. Overwriting the field with a non-young value prunes the entry.
2. **Minor GC**:
   - Scans direct Young roots from `stack`, `locals`, and `globals`.
   - Scans `RememberedSet` entries (avoiding a full scan of all Old objects).
   - Traverses reachable Young objects via BFS.
   - Reclaims unreachable Young objects, returns blocks to the free-list, and coalesces adjacent free blocks.
   - Increments `age` on surviving Young objects and promotes objects reaching `promotionThreshold` into `OLD`.

## 7. Major GC

1. Scans all roots (`stack`, `locals`, `globals`).
2. Traverses the complete object graph across both `YOUNG` and `OLD` generations.
3. Sweeps all unreachable objects across the entire heap.
4. Returns freed blocks, coalesces all adjacent free blocks, and prunes the `RememberedSet`.

## 8. Fragmentation Calculation

$$\text{External Fragmentation} = 1 - \frac{\text{Largest Contiguous Free Block}}{\text{Total Free Memory}}$$

When `Total Free Memory == 0`, fragmentation is safely reported as `0`.

## 9. Performance Cost Model

MEMCORE measures **Logical Collection Work** in deterministic simulation units rather than host wall-clock timing (which varies across browser tabs and CPUs):
- Root inspection: `+1` unit per root scanned
- Object graph traversal: `+1` unit per object visited
- Remembered-set scan: `+1` unit per remembered-set entry inspected
- Sweep step: `+1` unit per object checked (Young-only in Minor GC; full heap in Major GC)
- Promotion: `+2` units per promoted object
- Free-list coalescing: `+1` unit per block merge

## 10. Testing

Unit and integration tests are implemented in `src/engine/__tests__/runtime.test.ts` using **Vitest**:

```bash
npm install
npx vitest run
```

Covered scenarios include bytecode allocation, object graph mutation, root tracking, minor GC survival/reclamation, object aging & promotion, the critical Old-to-Young Remembered Set survival and post-unlink reclamation test, major GC on old objects, free block coalescing, strict capacity enforcement, invalid instruction/stack underflow handling, all sample workloads, and dual-VM strategy comparison.

## 11. Setup & Local Execution

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## 12. Deployment (Vercel)

The repository includes `vercel.json` for static SPA deployment on Vercel:

```bash
npm run build
```

Deploy via Vercel CLI (`vercel --prod`) or connect the Git repository in Vercel with:
- Build Command: `npm run build`
- Output Directory: `dist`

## 13. Known Limitations

- **Simulated Non-Moving Heap**: Addresses are logical simulated offsets (`0x10000+`) and objects are not physically relocated/compacted during promotion or Major GC (making fragmentation explicitly observable without compaction).
- **Single-Threaded Bytecode VM**: Execution runs single-threaded with a `10,000`-step safety limit per `run()` call to prevent infinite loops from freezing the browser tab.
- **Logical Work vs Hardware Latency**: Collection cost metrics count deterministic algorithmic operations rather than sub-millisecond hardware CPU pause durations.
