import { BytecodeParser } from './BytecodeParser';
import { GenerationalCollector } from './GenerationalCollector';
import { HeapManager } from './HeapManager';
import { MarkSweepCollector } from './MarkSweepCollector';
import type {
  CollectorStrategy,
  GcCycleResult,
  HeapConfig,
  ParseResult,
  ParsedInstruction,
  VMStateSnapshot,
  VMStatus,
  VMValue,
} from '../types/runtime';

export class VirtualMachine {
  public heap: HeapManager;
  public minorCollector: GenerationalCollector;
  public majorCollector: MarkSweepCollector;

  private strategy: CollectorStrategy = 'GENERATIONAL';
  private instructions: ParsedInstruction[] = [];
  private sourceCode = '';
  private pc = 0;
  private instructionCount = 0;
  private status: VMStatus = 'IDLE';
  private stack: VMValue[] = [];
  private locals: Record<string, VMValue> = {};
  private globals: Record<string, VMValue> = {};
  private consoleOutput: string[] = [];
  private errorMessage: string | null = null;
  private lastExecutedLine: number | null = null;

  constructor(config?: Partial<HeapConfig>, strategy: CollectorStrategy = 'GENERATIONAL') {
    this.heap = new HeapManager(config);
    this.minorCollector = new GenerationalCollector();
    this.majorCollector = new MarkSweepCollector();
    this.strategy = strategy;
  }

  public getStrategy(): CollectorStrategy {
    return this.strategy;
  }

  public setStrategy(strategy: CollectorStrategy): void {
    this.strategy = strategy;
  }

  public getSourceCode(): string {
    return this.sourceCode;
  }

  public getInstructions(): ParsedInstruction[] {
    return [...this.instructions];
  }

  public loadProgram(source: string): ParseResult {
    this.sourceCode = source;
    const parsed = BytecodeParser.parse(source);
    this.resetExecutionOnly();

    if (!parsed.ok) {
      this.instructions = [];
      this.status = 'ERROR';
      const firstErr = parsed.errors[0];
      this.errorMessage = `Line ${firstErr.lineNumber}: ${firstErr.message}`;
      this.heap.metrics.recordEvent(0, 'VM_ERROR', this.errorMessage);
      return parsed;
    }

    this.instructions = parsed.instructions;
    this.status = 'IDLE';
    this.heap.metrics.captureSnapshot(0, 'Init', this.heap.getFragmentationStats());
    return parsed;
  }

  public reset(config?: Partial<HeapConfig>): void {
    this.heap.reset(config);
    this.pc = 0;
    this.instructionCount = 0;
    this.stack = [];
    this.locals = {};
    this.globals = {};
    this.consoleOutput = [];
    this.errorMessage = null;
    this.lastExecutedLine = null;
    this.status = this.instructions.length > 0 ? 'IDLE' : 'IDLE';
    this.heap.metrics.captureSnapshot(0, 'Reset', this.heap.getFragmentationStats());
  }

  private resetExecutionOnly(): void {
    this.heap.reset();
    this.pc = 0;
    this.instructionCount = 0;
    this.stack = [];
    this.locals = {};
    this.globals = {};
    this.consoleOutput = [];
    this.errorMessage = null;
    this.lastExecutedLine = null;
    this.status = 'IDLE';
  }

  public pause(): void {
    if (this.status === 'RUNNING' || this.status === 'IDLE') {
      this.status = 'PAUSED';
    }
  }

  public resume(): void {
    if (this.status === 'PAUSED' || this.status === 'IDLE') {
      this.status = 'RUNNING';
    }
  }

  public stop(): void {
    if (this.status !== 'ERROR') {
      this.status = 'HALTED';
    }
  }

  public getRootObjectIds(): number[] {
    const roots = new Set<number>();
    for (const val of this.stack) {
      if (val.kind === 'ref') roots.add(val.objectId);
    }
    for (const val of Object.values(this.locals)) {
      if (val.kind === 'ref') roots.add(val.objectId);
    }
    for (const val of Object.values(this.globals)) {
      if (val.kind === 'ref') roots.add(val.objectId);
    }
    return Array.from(roots).sort((a, b) => a - b);
  }

  public runMinorGC(): GcCycleResult {
    const roots = this.getRootObjectIds();
    return this.minorCollector.runMinorGC(this.heap, roots, this.instructionCount);
  }

  public runMajorGC(): GcCycleResult {
    const roots = this.getRootObjectIds();
    return this.majorCollector.runMajorGC(this.heap, roots, this.instructionCount);
  }

  public dropRoot(scope: 'local' | 'global' | 'stack', keyOrIndex: string | number): boolean {
    if (scope === 'local') {
      const key = String(keyOrIndex);
      if (!(key in this.locals)) return false;
      const prev = this.locals[key];
      delete this.locals[key];
      this.heap.metrics.recordEvent(
        this.instructionCount,
        'ROOT_REMOVED',
        `Dropped local root '${key}'${prev.kind === 'ref' ? ` (was obj#${prev.objectId})` : ''}`,
        prev.kind === 'ref' ? prev.objectId : undefined
      );
      this.heap.metrics.captureSnapshot(
        this.instructionCount,
        `Drop ${key}`,
        this.heap.getFragmentationStats()
      );
      return true;
    }

    if (scope === 'global') {
      const key = String(keyOrIndex);
      if (!(key in this.globals)) return false;
      const prev = this.globals[key];
      delete this.globals[key];
      this.heap.metrics.recordEvent(
        this.instructionCount,
        'ROOT_REMOVED',
        `Dropped global root '${key}'${prev.kind === 'ref' ? ` (was obj#${prev.objectId})` : ''}`,
        prev.kind === 'ref' ? prev.objectId : undefined
      );
      this.heap.metrics.captureSnapshot(
        this.instructionCount,
        `Drop @${key}`,
        this.heap.getFragmentationStats()
      );
      return true;
    }

    const idx = Number(keyOrIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx >= this.stack.length) return false;
    const [removed] = this.stack.splice(idx, 1);
    this.heap.metrics.recordEvent(
      this.instructionCount,
      'ROOT_REMOVED',
      `Removed stack slot [${idx}]${removed.kind === 'ref' ? ` (was obj#${removed.objectId})` : ''}`,
      removed.kind === 'ref' ? removed.objectId : undefined
    );
    return true;
  }

  private fail(message: string): false {
    this.status = 'ERROR';
    this.errorMessage = message;
    this.heap.metrics.recordEvent(this.instructionCount, 'VM_ERROR', message);
    this.heap.metrics.captureSnapshot(
      this.instructionCount,
      'Error',
      this.heap.getFragmentationStats()
    );
    return false;
  }

  private popStack(op: string): VMValue | null {
    if (this.stack.length === 0) {
      this.fail(`Stack underflow during ${op} at PC=${this.pc}`);
      return null;
    }
    return this.stack.pop()!;
  }

  private isGlobalSlot(slot: string): boolean {
    return slot.startsWith('@') || slot.startsWith('g_') || slot.startsWith('global.');
  }

  private normalizeGlobalKey(slot: string): string {
    if (slot.startsWith('@')) return slot.slice(1);
    if (slot.startsWith('global.')) return slot.slice(7);
    return slot;
  }

  public step(): boolean {
    if (this.status === 'HALTED' || this.status === 'ERROR') {
      return false;
    }

    if (this.instructions.length === 0) {
      return this.fail('No valid bytecode instructions loaded');
    }

    if (this.pc < 0 || this.pc >= this.instructions.length) {
      this.status = 'HALTED';
      this.heap.metrics.recordEvent(this.instructionCount, 'VM_HALT', 'Program reached end of instructions');
      this.heap.metrics.captureSnapshot(
        this.instructionCount,
        'Halt',
        this.heap.getFragmentationStats()
      );
      return false;
    }

    const instr = this.instructions[this.pc];
    this.lastExecutedLine = instr.lineNumber;
    this.instructionCount++;

    let jumped = false;

    switch (instr.opcode) {
      case 'PUSH': {
        if (instr.operand === 'null') {
          this.stack.push({ kind: 'null' });
        } else {
          this.stack.push({ kind: 'num', value: Number(instr.operand) });
        }
        break;
      }

      case 'POP': {
        const val = this.popStack('POP');
        if (!val) return false;
        break;
      }

      case 'DUP': {
        if (this.stack.length === 0) {
          return this.fail(`Stack underflow during DUP at line ${instr.lineNumber}`);
        }
        const top = this.stack[this.stack.length - 1];
        this.stack.push({ ...top });
        break;
      }

      case 'ADD':
      case 'SUB':
      case 'MUL':
      case 'DIV': {
        const b = this.popStack(instr.opcode);
        if (!b) return false;
        const a = this.popStack(instr.opcode);
        if (!a) return false;

        if (a.kind !== 'num' || b.kind !== 'num') {
          return this.fail(
            `${instr.opcode} expects numeric operands at line ${instr.lineNumber}`
          );
        }

        if (instr.opcode === 'DIV' && b.value === 0) {
          return this.fail(`Division by zero at line ${instr.lineNumber}`);
        }

        let result = 0;
        if (instr.opcode === 'ADD') result = a.value + b.value;
        else if (instr.opcode === 'SUB') result = a.value - b.value;
        else if (instr.opcode === 'MUL') result = a.value * b.value;
        else result = a.value / b.value;

        this.stack.push({ kind: 'num', value: result });
        break;
      }

      case 'ALLOC': {
        const size = Number(instr.operand);
        const targetGen = this.strategy === 'GENERATIONAL' ? 'YOUNG' : 'OLD';
        let allocResult = this.heap.allocate(size, this.instructionCount, targetGen);

        if (!allocResult.ok && this.heap.config.autoGcOnPressure) {
          if (this.strategy === 'GENERATIONAL') {
            this.runMinorGC();
            allocResult = this.heap.allocate(size, this.instructionCount, 'YOUNG');
            if (!allocResult.ok) {
              this.runMajorGC();
              allocResult = this.heap.allocate(size, this.instructionCount, 'YOUNG');
            }
          } else {
            this.runMajorGC();
            allocResult = this.heap.allocate(size, this.instructionCount, 'OLD');
          }
        }

        if (!allocResult.ok) {
          this.heap.metrics.allocationFailures++;
          this.heap.metrics.recordEvent(
            this.instructionCount,
            'ALLOCATION_FAILURE',
            `Allocation failure (${size}B) at line ${instr.lineNumber}: ${allocResult.reason}`
          );
          return this.fail(`Allocation failed at line ${instr.lineNumber}: ${allocResult.reason}`);
        }

        this.stack.push({ kind: 'ref', objectId: allocResult.object.id });
        this.heap.metrics.captureSnapshot(
          this.instructionCount,
          `Step ${this.instructionCount}`,
          this.heap.getFragmentationStats()
        );
        break;
      }

      case 'STORE':
      case 'GSTORE': {
        const slot = String(instr.operand);
        const val = this.popStack(instr.opcode);
        if (!val) return false;

        const useGlobal = instr.opcode === 'GSTORE' || this.isGlobalSlot(slot);
        if (useGlobal) {
          const key = this.normalizeGlobalKey(slot);
          this.globals[key] = val;
          this.heap.metrics.recordEvent(
            this.instructionCount,
            'ROOT_STORED',
            `Stored global '${key}' = ${this.formatValue(val)}`,
            val.kind === 'ref' ? val.objectId : undefined
          );
        } else {
          this.locals[slot] = val;
          this.heap.metrics.recordEvent(
            this.instructionCount,
            'ROOT_STORED',
            `Stored local '${slot}' = ${this.formatValue(val)}`,
            val.kind === 'ref' ? val.objectId : undefined
          );
        }
        break;
      }

      case 'LOAD':
      case 'GLOAD': {
        const slot = String(instr.operand);
        const useGlobal = instr.opcode === 'GLOAD' || this.isGlobalSlot(slot);
        if (useGlobal) {
          const key = this.normalizeGlobalKey(slot);
          if (!(key in this.globals)) {
            return this.fail(`Undefined global slot '${key}' at line ${instr.lineNumber}`);
          }
          this.stack.push({ ...this.globals[key] });
        } else {
          if (!(slot in this.locals)) {
            return this.fail(`Undefined local slot '${slot}' at line ${instr.lineNumber}`);
          }
          this.stack.push({ ...this.locals[slot] });
        }
        break;
      }

      case 'DROP_REF': {
        const slot = String(instr.operand);
        if (this.isGlobalSlot(slot)) {
          const key = this.normalizeGlobalKey(slot);
          this.dropRoot('global', key);
        } else if (slot in this.locals) {
          this.dropRoot('local', slot);
        } else if (slot in this.globals) {
          this.dropRoot('global', slot);
        }
        break;
      }

      case 'SET_FIELD': {
        const fieldName = String(instr.operand);
        const value = this.popStack('SET_FIELD');
        if (!value) return false;
        const targetRef = this.popStack('SET_FIELD');
        if (!targetRef) return false;

        if (targetRef.kind !== 'ref') {
          return this.fail(
            `SET_FIELD '${fieldName}' requires an object reference, got ${this.formatValue(targetRef)} at line ${instr.lineNumber}`
          );
        }

        const res = this.heap.setField(targetRef.objectId, fieldName, value, this.instructionCount);
        if (!res.ok) {
          return this.fail(`Line ${instr.lineNumber}: ${res.reason}`);
        }
        break;
      }

      case 'GET_FIELD': {
        const fieldName = String(instr.operand);
        const targetRef = this.popStack('GET_FIELD');
        if (!targetRef) return false;

        if (targetRef.kind !== 'ref') {
          return this.fail(
            `GET_FIELD '${fieldName}' requires an object reference, got ${this.formatValue(targetRef)} at line ${instr.lineNumber}`
          );
        }

        const res = this.heap.getField(targetRef.objectId, fieldName);
        if (!res.ok) {
          return this.fail(`Line ${instr.lineNumber}: ${res.reason}`);
        }
        this.stack.push({ ...res.value });
        break;
      }

      case 'JUMP': {
        const target = instr.resolvedTarget;
        if (target === undefined) {
          return this.fail(`Unresolved JUMP target at line ${instr.lineNumber}`);
        }
        this.pc = target;
        jumped = true;
        break;
      }

      case 'JUMP_IF_ZERO': {
        const cond = this.popStack('JUMP_IF_ZERO');
        if (!cond) return false;
        const target = instr.resolvedTarget;
        if (target === undefined) {
          return this.fail(`Unresolved JUMP_IF_ZERO target at line ${instr.lineNumber}`);
        }
        const isZero =
          (cond.kind === 'num' && cond.value === 0) || cond.kind === 'null';
        if (isZero) {
          this.pc = target;
          jumped = true;
        }
        break;
      }

      case 'PRINT': {
        const val = this.popStack('PRINT');
        if (!val) return false;
        const formatted = this.formatValue(val);
        this.consoleOutput.push(formatted);
        this.heap.metrics.recordEvent(
          this.instructionCount,
          'VM_OUTPUT',
          `PRINT: ${formatted}`,
          val.kind === 'ref' ? val.objectId : undefined
        );
        break;
      }

      case 'HALT': {
        this.status = 'HALTED';
        this.heap.metrics.recordEvent(
          this.instructionCount,
          'VM_HALT',
          `VM halted cleanly after ${this.instructionCount} instructions`
        );
        this.heap.metrics.captureSnapshot(
          this.instructionCount,
          'Halt',
          this.heap.getFragmentationStats()
        );
        this.pc++;
        return false;
      }
    }

    if (!jumped) {
      this.pc++;
    }

    if (this.pc >= this.instructions.length) {
      this.status = 'HALTED';
      this.heap.metrics.recordEvent(
        this.instructionCount,
        'VM_HALT',
        `Program completed after ${this.instructionCount} instructions`
      );
      this.heap.metrics.captureSnapshot(
        this.instructionCount,
        'Complete',
        this.heap.getFragmentationStats()
      );
      return false;
    }

    return true;
  }

  public run(maxSteps = 10000): { executed: number; status: VMStatus } {
    if (this.status === 'HALTED' || this.status === 'ERROR') {
      return { executed: 0, status: this.status };
    }
    this.status = 'RUNNING';
    let executed = 0;
    while (executed < maxSteps && this.status === 'RUNNING') {
      const canContinue = this.step();
      executed++;
      if (!canContinue) break;
    }
    if (executed >= maxSteps && this.status === 'RUNNING') {
      this.fail(`Execution step limit (${maxSteps}) exceeded (possible infinite loop)`);
    }
    return { executed, status: this.status };
  }

  public getSnapshot(): VMStateSnapshot {
    const frag = this.heap.getFragmentationStats();
    return {
      status: this.status,
      pc: this.pc,
      instructionCount: this.instructionCount,
      stack: this.stack.map((v) => ({ ...v })),
      locals: { ...this.locals },
      globals: { ...this.globals },
      consoleOutput: [...this.consoleOutput],
      errorMessage: this.errorMessage,
      lastExecutedLine: this.lastExecutedLine,
      strategy: this.strategy,
      config: { ...this.heap.config },
      objects: this.heap.getAllObjects().map((o) => ({
        ...o,
        fields: { ...o.fields },
        references: [...o.references],
      })),
      reclaimedHistory: this.heap.getReclaimedHistory(),
      blocks: this.heap.allocator.getBlocks(),
      rememberedSetIds: this.heap.rememberedSet.getEntries(),
      fragmentation: frag,
      metrics: this.heap.metrics.getSummary(frag),
      metricHistory: this.heap.metrics.getHistory(),
      events: this.heap.metrics.getEvents(),
    };
  }

  private formatValue(val: VMValue): string {
    if (val.kind === 'num') return String(val.value);
    if (val.kind === 'ref') return `ref<obj#${val.objectId}>`;
    return 'null';
  }
}
