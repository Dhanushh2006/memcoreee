import React from 'react';

const INSTRUCTIONS = [
  { op: 'PUSH <val>', stack: '→ [val]', desc: 'Pushes a finite number or null literal onto the operand stack.' },
  { op: 'POP', stack: '[val] →', desc: 'Discards the top value from the operand stack.' },
  { op: 'DUP', stack: '[a] → [a, a]', desc: 'Duplicates the top operand stack entry.' },
  { op: 'ADD / SUB / MUL / DIV', stack: '[a, b] → [res]', desc: 'Pops two numeric values, computes arithmetic, and pushes result.' },
  { op: 'ALLOC <bytes>', stack: '→ [ref]', desc: 'Allocates a Young object via first-fit free-list and pushes its object reference.' },
  { op: 'STORE <slot>', stack: '[val] →', desc: 'Stores top value into a local root slot (or global if prefixed with @).' },
  { op: 'LOAD <slot>', stack: '→ [val]', desc: 'Pushes the value held in the named local or global slot.' },
  { op: 'GSTORE <slot> / GLOAD <slot>', stack: '[val] → / → [val]', desc: 'Explicitly stores or loads a global root reference.' },
  { op: 'SET_FIELD <name>', stack: '[objRef, val] →', desc: 'Sets obj.fields[name] = val and fires the Old-to-Young write barrier.' },
  { op: 'GET_FIELD <name>', stack: '[objRef] → [val]', desc: 'Reads obj.fields[name] (or null if unset) onto the stack.' },
  { op: 'DROP_REF <slot>', stack: '—', desc: 'Removes a root slot from locals or globals so unreferenced objects become reclaimable.' },
  { op: 'JUMP <label|idx>', stack: '—', desc: 'Unconditional jump to a label or bytecode instruction index.' },
  { op: 'JUMP_IF_ZERO <label|idx>', stack: '[cond] →', desc: 'Pops top value and jumps if numeric 0 or null.' },
  { op: 'PRINT', stack: '[val] →', desc: 'Pops top value and appends formatted output to the VM console.' },
  { op: 'HALT', stack: '—', desc: 'Cleanly terminates VM execution.' },
];

export const Documentation: React.FC = () => {
  return (
    <div className="space-y-6 max-w-5xl">
      <section className="bg-[#11151C] border border-slate-800/80 rounded-lg p-6 space-y-3">
        <h2 className="text-lg font-display font-semibold text-white">
          01. Architecture & Generational Hypothesis
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Industrial controllers, automotive infotainment stacks, and low-latency trading gateways allocate
          high volumes of short-lived frame or packet objects alongside persistent state tables.
          A single-space stop-the-world collector scans every live object in memory on every cycle, scaling
          pause work with total live heap size.
        </p>
        <p className="text-sm text-slate-300 leading-relaxed">
          MEMCORE partitions logical object lifetimes into a <strong>Young Generation</strong> and an{' '}
          <strong>Old Generation</strong> backed by a strict first-fit free-list allocator. New allocations
          enter Young; Minor GC traces only roots and the Remembered Set, aging survivors and promoting
          long-lived state into Old once they reach the configured promotion threshold.
        </p>
      </section>

      <section className="bg-[#11151C] border border-slate-800/80 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/80">
          <h2 className="text-base font-display font-semibold text-white">
            02. Bytecode Instruction Set Specification
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0D1015] text-slate-400 border-b border-slate-800/80">
              <tr>
                <th className="py-2.5 px-4 font-medium">Instruction</th>
                <th className="py-2.5 px-4 font-medium">Stack Effect</th>
                <th className="py-2.5 px-4 font-medium">Semantics</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {INSTRUCTIONS.map((item) => (
                <tr key={item.op} className="hover:bg-slate-800/30">
                  <td className="py-2.5 px-4 font-mono text-cyan-300 whitespace-nowrap">
                    {item.op}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-300 whitespace-nowrap">
                    {item.stack}
                  </td>
                  <td className="py-2.5 px-4 text-slate-300">{item.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="bg-[#11151C] border border-slate-800/80 rounded-lg p-6 space-y-2.5">
          <h3 className="text-base font-display font-semibold text-white">
            03. Write Barrier & Remembered Set
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Minor GC avoids scanning every Old object by relying on a write barrier inside{' '}
            <code className="text-cyan-300">SET_FIELD</code> and object promotion. Whenever an Old-generation
            object acquires a reference to a Young-generation object, the parent ID is recorded in the{' '}
            <code className="text-amber-300">RememberedSet</code>.
          </p>
          <p className="text-xs text-slate-300 leading-relaxed">
            During Minor GC, the collector treats Young targets referenced by RememberedSet entries as roots,
            preserving young objects reachable solely through tenured parents. If that field is overwritten
            later, the write barrier prunes the stale entry so the Young object can be reclaimed.
          </p>
        </section>

        <section className="bg-[#11151C] border border-slate-800/80 rounded-lg p-6 space-y-2.5">
          <h3 className="text-base font-display font-semibold text-white">
            04. First-Fit Allocator & Fragmentation Model
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            The simulated heap maintains sorted contiguous blocks across <code className="text-slate-200">[0, totalCapacity)</code>.
            Allocations select the first free block large enough for the requested byte size and split any
            remainder. Reclaimed objects return their block to the free-list and coalesce adjacent free regions.
          </p>
          <div className="bg-[#090B0E] border border-slate-800 rounded p-3 font-mono text-xs text-amber-300">
            Fragmentation = 1 - (LargestContiguousFreeBlock / TotalFreeMemory)
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Logical collection work counts deterministic simulation operations (root scans, object visits,
            remembered-set checks, sweep passes, and promotions) rather than host wall-clock timing.
          </p>
        </section>
      </div>
    </div>
  );
};
