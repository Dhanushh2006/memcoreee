/**
 * Tracks old-generation object IDs that hold references to at least one young-generation object.
 * Populated via write barriers on SET_FIELD and promotion, enabling minor GC to discover
 * old-to-young roots without scanning the entire old generation.
 */
export class RememberedSet {
  private oldObjectIds = new Set<number>();

  public add(oldObjectId: number): boolean {
    const sizeBefore = this.oldObjectIds.size;
    this.oldObjectIds.add(oldObjectId);
    return this.oldObjectIds.size > sizeBefore;
  }

  public remove(oldObjectId: number): boolean {
    return this.oldObjectIds.delete(oldObjectId);
  }

  public has(oldObjectId: number): boolean {
    return this.oldObjectIds.has(oldObjectId);
  }

  public getEntries(): number[] {
    return Array.from(this.oldObjectIds).sort((a, b) => a - b);
  }

  public size(): number {
    return this.oldObjectIds.size;
  }

  public clear(): void {
    this.oldObjectIds.clear();
  }
}
