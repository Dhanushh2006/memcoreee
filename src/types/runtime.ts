export type Generation = 'YOUNG' | 'OLD';

export type CollectorStrategy = 'GENERATIONAL' | 'MARK_SWEEP';

export type ObjectActionState =
  | 'ALLOCATED'
  | 'SURVIVED'
  | 'PROMOTED'
  | 'RECLAIMED'
  | 'NORMAL';

export type VMValue =
  | { kind: 'num'; value: number }
  | { kind: 'ref'; objectId: number }
  | { kind: 'null' };

export interface HeapObject {
  id: number;
  address: number; // Byte offset in simulated heap (0 .. totalCapacity - 1)
  virtualAddress: number; // Base address + offset (e.g. 0x10000 + address)
  size: number;
  generation: Generation;
  age: number;
  fields: Record<string, VMValue>;
  references: number[]; // Unique referenced object IDs derived from fields
  reachable: boolean;
  lastAction: ObjectActionState;
  allocationOrder: number;
  createdAtStep: number;
}

export interface MemoryBlock {
  startAddress: number;
  virtualAddress: number;
  size: number;
  allocated: boolean;
  objectId: number | null;
  generation: Generation | null;
}

export interface HeapConfig {
  totalCapacity: number;
  youngCapacity: number;
  oldCapacity: number;
  promotionThreshold: number;
  autoGcOnPressure: boolean;
}

export interface FragmentationStats {
  totalCapacity: number;
  usedMemory: number;
  freeMemory: number;
  youngUsed: number;
  youngCapacity: number;
  oldUsed: number;
  oldCapacity: number;
  largestContiguousFreeBlock: number;
  freeBlockCount: number;
  allocatedBlockCount: number;
  externalFragmentation: number; // 0..1 ratio
}

export type RuntimeEventType =
  | 'ALLOCATION'
  | 'REFERENCE_CREATED'
  | 'ROOT_STORED'
  | 'ROOT_REMOVED'
  | 'WRITE_BARRIER'
  | 'MINOR_GC'
  | 'MAJOR_GC'
  | 'PROMOTION'
  | 'RECLAMATION'
  | 'ALLOCATION_FAILURE'
  | 'VM_OUTPUT'
  | 'VM_ERROR'
  | 'VM_HALT';

export interface RuntimeEvent {
  id: number;
  step: number;
  timestamp: number;
  type: RuntimeEventType;
  message: string;
  objectId?: number;
  details?: Record<string, string | number | boolean>;
}

export interface MetricSnapshot {
  step: number;
  label: string;
  heapUtilizationPct: number;
  youngUtilizationPct: number;
  oldUtilizationPct: number;
  usedMemory: number;
  freeMemory: number;
  activeObjects: number;
  allocatedObjects: number;
  reclaimedObjects: number;
  promotedObjects: number;
  fragmentationPct: number;
  minorGcCount: number;
  majorGcCount: number;
  logicalWorkUnits: number;
}

export interface RuntimeMetricsSummary {
  allocatedObjects: number;
  activeObjects: number;
  reclaimedObjects: number;
  promotedObjects: number;
  memoryAllocated: number;
  memoryReclaimed: number;
  youngUsed: number;
  youngCapacity: number;
  youngUtilizationPct: number;
  oldUsed: number;
  oldCapacity: number;
  oldUtilizationPct: number;
  totalUsed: number;
  totalCapacity: number;
  heapUtilizationPct: number;
  minorGcCount: number;
  majorGcCount: number;
  allocationFailures: number;
  objectsInspected: number;
  logicalWorkUnits: number;
  externalFragmentationPct: number;
  largestFreeBlock: number;
  freeBlockCount: number;
}

export type OpCode =
  | 'PUSH'
  | 'POP'
  | 'DUP'
  | 'ADD'
  | 'SUB'
  | 'MUL'
  | 'DIV'
  | 'ALLOC'
  | 'STORE'
  | 'LOAD'
  | 'GSTORE'
  | 'GLOAD'
  | 'SET_FIELD'
  | 'GET_FIELD'
  | 'DROP_REF'
  | 'JUMP'
  | 'JUMP_IF_ZERO'
  | 'PRINT'
  | 'HALT';

export interface ParsedInstruction {
  index: number;
  lineNumber: number;
  rawLine: string;
  opcode: OpCode;
  operand?: string | number;
  resolvedTarget?: number;
}

export interface ParseResult {
  ok: boolean;
  instructions: ParsedInstruction[];
  labels: Record<string, number>;
  errors: Array<{ lineNumber: number; message: string; rawLine: string }>;
}

export type VMStatus = 'IDLE' | 'RUNNING' | 'PAUSED' | 'HALTED' | 'ERROR';

export interface GcCycleResult {
  type: 'MINOR' | 'MAJOR';
  inspectedCount: number;
  reclaimedIds: number[];
  reclaimedBytes: number;
  promotedIds: number[];
  survivedIds: number[];
  rememberedSetCount: number;
  logicalWorkUnits: number;
}

export interface VMStateSnapshot {
  status: VMStatus;
  pc: number;
  instructionCount: number;
  stack: VMValue[];
  locals: Record<string, VMValue>;
  globals: Record<string, VMValue>;
  consoleOutput: string[];
  errorMessage: string | null;
  lastExecutedLine: number | null;
  strategy: CollectorStrategy;
  config: HeapConfig;
  objects: HeapObject[];
  reclaimedHistory: Array<{
    id: number;
    address: number;
    size: number;
    generation: Generation;
    age: number;
    reclaimedAtStep: number;
    byCollection: 'MINOR' | 'MAJOR';
  }>;
  blocks: MemoryBlock[];
  rememberedSetIds: number[];
  fragmentation: FragmentationStats;
  metrics: RuntimeMetricsSummary;
  metricHistory: MetricSnapshot[];
  events: RuntimeEvent[];
}

export interface SampleProgram {
  id: string;
  title: string;
  category: string;
  summary: string;
  description: string;
  recommendedConfig?: Partial<HeapConfig>;
  code: string;
}

export interface CollectorComparisonResult {
  workloadName: string;
  instructionCount: number;
  generational: RuntimeMetricsSummary;
  markSweep: RuntimeMetricsSummary;
  generationalHistory: MetricSnapshot[];
  markSweepHistory: MetricSnapshot[];
}
