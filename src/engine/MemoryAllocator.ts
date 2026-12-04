import type { Generation, MemoryBlock } from '../types/runtime';

export const HEAP_BASE_VIRTUAL_ADDRESS = 0x10000;

/**
 * First-fit free-list memory allocator over a contiguous byte range [0, totalCapacity).
 * Maintains sorted blocks, splits free blocks on allocation, and coalesces adjacent free blocks on free.
 */
export class MemoryAllocator {
  private totalCapacity: number;
  private blocks: MemoryBlock[];

  constructor(totalCapacity: number) {
    if (!Number.isInteger(totalCapacity) || totalCapacity <= 0) {
      throw new Error(`Invalid heap totalCapacity: ${totalCapacity}`);
    }
    this.totalCapacity = totalCapacity;
    this.blocks = [
      {
        startAddress: 0,
        virtualAddress: HEAP_BASE_VIRTUAL_ADDRESS,
        size: totalCapacity,
        allocated: false,
        objectId: null,
        generation: null,
      },
    ];
  }

  public getTotalCapacity(): number {
    return this.totalCapacity;
  }

  public getBlocks(): MemoryBlock[] {
    return this.blocks.map((b) => ({ ...b }));
  }

  /**
   * Checks whether at least one free block can satisfy `size` bytes via first-fit.
   */
  public canAllocate(size: number): boolean {
    if (size <= 0) return false;
    return this.blocks.some((b) => !b.allocated && b.size >= size);
  }

  /**
   * Allocates `size` bytes for `objectId` in `generation` using first-fit.
   * Returns the start address on success, or null if no sufficiently large contiguous free block exists.
   */
  public allocate(
    size: number,
    objectId: number,
    generation: Generation
  ): { startAddress: number; virtualAddress: number } | null {
    if (!Number.isInteger(size) || size <= 0) {
      return null;
    }

    const idx = this.blocks.findIndex((b) => !b.allocated && b.size >= size);
    if (idx === -1) {
      return null;
    }

    const freeBlock = this.blocks[idx];
    const startAddress = freeBlock.startAddress;
    const virtualAddress = HEAP_BASE_VIRTUAL_ADDRESS + startAddress;

    const allocatedBlock: MemoryBlock = {
      startAddress,
      virtualAddress,
      size,
      allocated: true,
      objectId,
      generation,
    };

    if (freeBlock.size === size) {
      this.blocks.splice(idx, 1, allocatedBlock);
    } else {
      const remainder: MemoryBlock = {
        startAddress: startAddress + size,
        virtualAddress: HEAP_BASE_VIRTUAL_ADDRESS + startAddress + size,
        size: freeBlock.size - size,
        allocated: false,
        objectId: null,
        generation: null,
      };
      this.blocks.splice(idx, 1, allocatedBlock, remainder);
    }

    return { startAddress, virtualAddress };
  }

  /**
   * Updates the generation tag on an allocated block (used on promotion).
   */
  public updateBlockGeneration(objectId: number, generation: Generation): void {
    const block = this.blocks.find((b) => b.allocated && b.objectId === objectId);
    if (block) {
      block.generation = generation;
    }
  }

  /**
   * Frees the block belonging to `objectId` and coalesces any adjacent free blocks.
   * Returns the number of bytes freed, and how many coalesce merges occurred.
   */
  public free(objectId: number): { freedBytes: number; merges: number } {
    const idx = this.blocks.findIndex((b) => b.allocated && b.objectId === objectId);
    if (idx === -1) {
      return { freedBytes: 0, merges: 0 };
    }

    const freedBytes = this.blocks[idx].size;
    this.blocks[idx] = {
      ...this.blocks[idx],
      allocated: false,
      objectId: null,
      generation: null,
    };

    const merges = this.coalesceAround(idx);
    return { freedBytes, merges };
  }

  /**
   * Coalesces adjacent free blocks across the entire list (safe after bulk sweeps).
   */
  public coalesceAll(): number {
    let merges = 0;
    let i = 0;
    while (i < this.blocks.length - 1) {
      const curr = this.blocks[i];
      const next = this.blocks[i + 1];
      if (!curr.allocated && !next.allocated) {
        this.blocks[i] = {
          startAddress: curr.startAddress,
          virtualAddress: curr.virtualAddress,
          size: curr.size + next.size,
          allocated: false,
          objectId: null,
          generation: null,
        };
        this.blocks.splice(i + 1, 1);
        merges++;
      } else {
        i++;
      }
    }
    return merges;
  }

  private coalesceAround(index: number): number {
    let merges = 0;
    let currentIdx = index;

    // Coalesce with next block if free
    if (currentIdx + 1 < this.blocks.length && !this.blocks[currentIdx + 1].allocated) {
      const curr = this.blocks[currentIdx];
      const next = this.blocks[currentIdx + 1];
      this.blocks[currentIdx] = {
        startAddress: curr.startAddress,
        virtualAddress: curr.virtualAddress,
        size: curr.size + next.size,
        allocated: false,
        objectId: null,
        generation: null,
      };
      this.blocks.splice(currentIdx + 1, 1);
      merges++;
    }

    // Coalesce with previous block if free
    if (currentIdx - 1 >= 0 && !this.blocks[currentIdx - 1].allocated) {
      const prev = this.blocks[currentIdx - 1];
      const curr = this.blocks[currentIdx];
      this.blocks[currentIdx - 1] = {
        startAddress: prev.startAddress,
        virtualAddress: prev.virtualAddress,
        size: prev.size + curr.size,
        allocated: false,
        objectId: null,
        generation: null,
      };
      this.blocks.splice(currentIdx, 1);
      merges++;
    }

    return merges;
  }

  public getUsedMemory(): number {
    return this.blocks.reduce((sum, b) => (b.allocated ? sum + b.size : sum), 0);
  }

  public getFreeMemory(): number {
    return this.blocks.reduce((sum, b) => (!b.allocated ? sum + b.size : sum), 0);
  }

  public getFreeBlocks(): MemoryBlock[] {
    return this.blocks.filter((b) => !b.allocated).map((b) => ({ ...b }));
  }

  public getLargestContiguousFreeBlock(): number {
    let largest = 0;
    for (const block of this.blocks) {
      if (!block.allocated && block.size > largest) {
        largest = block.size;
      }
    }
    return largest;
  }

  /**
   * External Fragmentation = 1 - (Largest contiguous free block / Total free memory)
   * Returns 0 when free memory is 0.
   */
  public getExternalFragmentation(): number {
    const totalFree = this.getFreeMemory();
    if (totalFree <= 0) {
      return 0;
    }
    const largest = this.getLargestContiguousFreeBlock();
    const ratio = 1 - largest / totalFree;
    return Math.max(0, Math.min(1, ratio));
  }
}
