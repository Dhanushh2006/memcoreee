import type { SampleProgram } from '../types/runtime';

export const SAMPLE_PROGRAMS: SampleProgram[] = [
  {
    id: 'basic_allocation',
    title: 'Basic Allocation',
    category: 'Fundamentals',
    summary: 'Allocate objects, wire references, and inspect heap blocks.',
    description:
      'Creates a root controller node, attaches two child sensor payloads, stores a numeric telemetry value, and reads back a field onto the console.',
    recommendedConfig: {
      youngCapacity: 768,
      oldCapacity: 1280,
      totalCapacity: 2048,
      promotionThreshold: 3,
      autoGcOnPressure: true,
    },
    code: `; A. Basic Allocation — Object Graph & Field Access
ALLOC 128            ; obj#1: controller node
DUP
PUSH 42
SET_FIELD controllerId
DUP
ALLOC 64             ; obj#2: sensor payload A
SET_FIELD sensorA
DUP
ALLOC 64             ; obj#3: sensor payload B
SET_FIELD sensorB
GSTORE @controller   ; keep controller in global root

; Read back controllerId field
GLOAD @controller
GET_FIELD controllerId
PRINT

; Allocate one unreferenced temporary buffer (64B)
ALLOC 64
POP
HALT`,
  },
  {
    id: 'short_lived_storm',
    title: 'Short-Lived Object Storm',
    category: 'Minor GC Churn',
    summary: 'Allocate transient packets in a loop without retaining roots.',
    description:
      'Simulates high-frequency telemetry packet parsing. Allocates 14 transient 96B buffers in Young Generation while keeping a single 64B config root alive.',
    recommendedConfig: {
      youngCapacity: 512,
      oldCapacity: 1024,
      totalCapacity: 1536,
      promotionThreshold: 3,
      autoGcOnPressure: true,
    },
    code: `; B. Short-Lived Object Storm — Young Generation Churn
ALLOC 64
GSTORE @runtimeCfg   ; persistent root

PUSH 14
STORE counter

storm_loop:
LOAD counter
JUMP_IF_ZERO storm_done

ALLOC 96             ; transient packet (popped immediately)
DUP
LOAD counter
SET_FIELD seq
POP                  ; drops stack reference -> unreachable

LOAD counter
PUSH 1
SUB
STORE counter
JUMP storm_loop

storm_done:
GLOAD @runtimeCfg
PRINT
HALT`,
  },
  {
    id: 'long_lived_workload',
    title: 'Long-Lived Object Workload',
    category: 'Promotion & Tenure',
    summary: 'Maintain persistent roots across GC cycles to trigger Old promotion.',
    description:
      'Creates persistent system tables and runs periodic transient allocations so long-lived objects age through Minor GC cycles and promote into Old Generation.',
    recommendedConfig: {
      youngCapacity: 640,
      oldCapacity: 1408,
      totalCapacity: 2048,
      promotionThreshold: 2,
      autoGcOnPressure: true,
    },
    code: `; C. Long-Lived Object Workload — Promotion into Old Generation
ALLOC 128
GSTORE @routingTable
ALLOC 128
GSTORE @sessionPool
ALLOC 96
GSTORE @deviceIndex

; Wire nested structure inside routingTable
GLOAD @routingTable
ALLOC 64
SET_FIELD primaryEntry

; Run allocation cycles to trigger Minor GCs & age survivors
PUSH 12
STORE cycles

age_loop:
LOAD cycles
JUMP_IF_ZERO age_done

ALLOC 128            ; transient burst forcing minor GC
POP

LOAD cycles
PUSH 1
SUB
STORE cycles
JUMP age_loop

age_done:
GLOAD @routingTable
PRINT
HALT`,
  },
  {
    id: 'mixed_allocation',
    title: 'Mixed Allocation',
    category: 'Generational Benchmark',
    summary: 'Combine tenured application state with short-lived frame allocations.',
    description:
      'Models an automotive infotainment loop: 4 persistent state objects promoted to Old Generation while 18 short-lived frame buffers churn through Young Generation.',
    recommendedConfig: {
      youngCapacity: 640,
      oldCapacity: 1408,
      totalCapacity: 2048,
      promotionThreshold: 2,
      autoGcOnPressure: true,
    },
    code: `; D. Mixed Allocation — Tenured State + Young Churn
ALLOC 128
GSTORE @navEngine
ALLOC 128
GSTORE @canBusState
ALLOC 96
GSTORE @audioMixer
ALLOC 96
GSTORE @clusterUi

; Churn transient frame objects while retaining globals
PUSH 18
STORE frames

frame_loop:
LOAD frames
JUMP_IF_ZERO mixed_done

ALLOC 160            ; temporary render command
DUP
PUSH 1
SET_FIELD frameFlag
POP

ALLOC 96             ; temporary telemetry sample
POP

LOAD frames
PUSH 1
SUB
STORE frames
JUMP frame_loop

mixed_done:
GLOAD @navEngine
PRINT
HALT`,
  },
  {
    id: 'reference_retention',
    title: 'Reference Retention',
    category: 'Write Barrier & Graph',
    summary: 'Build an object graph, drop selected roots, and inspect retention.',
    description:
      'Constructs a root parent linked to a child and grandchild, plus an isolated branch whose root is dropped via DROP_REF so you can observe selective reclamation.',
    recommendedConfig: {
      youngCapacity: 768,
      oldCapacity: 1280,
      totalCapacity: 2048,
      promotionThreshold: 2,
      autoGcOnPressure: true,
    },
    code: `; E. Reference Retention — Object Graph & DROP_REF
ALLOC 128            ; obj#1: rootContainer
STORE rootContainer

ALLOC 64             ; obj#2: activeChild
STORE activeChild

ALLOC 64             ; obj#3: grandchild
STORE grandchild

; Link activeChild.leaf = grandchild
LOAD activeChild
LOAD grandchild
SET_FIELD leaf

; Link rootContainer.primary = activeChild
LOAD rootContainer
LOAD activeChild
SET_FIELD primary

; Drop direct local roots to child & grandchild (still reachable via rootContainer)
DROP_REF activeChild
DROP_REF grandchild

; Create an orphan branch and drop its root
ALLOC 96             ; obj#4: orphanParent
STORE orphan
LOAD orphan
ALLOC 48             ; obj#5: orphanLeaf
SET_FIELD extra
DROP_REF orphan

; Trigger young churn or run Minor GC manually to reclaim obj#4 & obj#5
LOAD rootContainer
PRINT
HALT`,
  },
  {
    id: 'memory_pressure',
    title: 'Memory Pressure',
    category: 'Capacity & OOM Guard',
    summary: 'Retain allocations until heap limits trigger GC and capacity errors.',
    description:
      'Allocates 256B blocks and retains them in an object chain until Young/Old capacity limits are exhausted, demonstrating strict capacity enforcement.',
    recommendedConfig: {
      youngCapacity: 512,
      oldCapacity: 768,
      totalCapacity: 1280,
      promotionThreshold: 2,
      autoGcOnPressure: true,
    },
    code: `; F. Memory Pressure — Strict Heap Capacity Enforcement
ALLOC 256
STORE head

ALLOC 256
STORE n1
LOAD head
LOAD n1
SET_FIELD next

ALLOC 256
STORE n2
LOAD n1
LOAD n2
SET_FIELD next

ALLOC 256
STORE n3
LOAD n2
LOAD n3
SET_FIELD next

; Exceeds 1280B capacity if retained -> triggers GC then Allocation Failure
ALLOC 256
STORE n4
ALLOC 256
STORE n5
HALT`,
  },
  {
    id: 'fragmentation_challenge',
    title: 'Fragmentation Challenge',
    category: 'Free-List & Coalescing',
    summary: 'Create alternating allocated and freed blocks to measure external fragmentation.',
    description:
      'Allocates 5 adjacent 192B blocks, drops alternating slots (b1 and b3), and leaves live anchors in between so Major/Minor GC creates measurable external fragmentation.',
    recommendedConfig: {
      youngCapacity: 1024,
      oldCapacity: 1024,
      totalCapacity: 2048,
      promotionThreshold: 3,
      autoGcOnPressure: false,
    },
    code: `; Fragmentation Challenge — Alternating Live & Reclaimed Holes
ALLOC 192
STORE b0
ALLOC 192
STORE b1
ALLOC 192
STORE b2
ALLOC 192
STORE b3
ALLOC 192
STORE b4

; Drop alternating slots b1 and b3 to create non-contiguous free holes
DROP_REF b1
DROP_REF b3

; Now run Minor GC or Major GC to reclaim b1 and b3 and inspect fragmentation!
HALT`,
  },
];
