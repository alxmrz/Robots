import type ConstructionTask from "@app/construction/ConstructionTask";

interface QueueEntry {
  task: ConstructionTask;
  seq: number;
}

export default class ConstructionQueue {
  private entries: QueueEntry[];

  private nextSeq: number;

  constructor() {
    this.entries = [];
    this.nextSeq = 0;
  }

  add(task: ConstructionTask): void {
    this.entries.push({ task, seq: this.nextSeq });
    this.nextSeq += 1;
  }

  next(): ConstructionTask | null {
    const entry = this.sortedEntries().shift();

    if (!entry) {
      return null;
    }

    this.removeEntry(entry);

    return entry.task;
  }

  nextReady(): ConstructionTask | null {
    const entry = this.sortedEntries().find((candidate) => candidate.task.isReady());

    if (!entry) {
      return null;
    }

    this.removeEntry(entry);

    return entry.task;
  }

  sortedEntries(): QueueEntry[] {
    return this.entries.slice().sort(compareEntries);
  }

  removeEntry(entry: QueueEntry): void {
    this.entries = this.entries.filter((candidate) => candidate !== entry);
  }

  list(): ConstructionTask[] {
    return this.sortedEntries().map((entry) => entry.task);
  }

  remove(task: ConstructionTask): void {
    this.entries = this.entries.filter((entry) => entry.task !== task);
  }

  has(task: ConstructionTask): boolean {
    return this.entries.some((entry) => entry.task === task);
  }

  size(): number {
    return this.entries.length;
  }

  isEmpty(): boolean {
    return this.entries.length === 0;
  }
}

function compareEntries(first: QueueEntry, second: QueueEntry): number {
  const keys = entryKeys(first);
  const other = entryKeys(second);
  const index = Math.max(keys.findIndex((value, position) => value !== other[position]), 0);

  return keys[index]! - other[index]!;
}

function entryKeys(entry: QueueEntry): number[] {
  return [kindRank(entry.task), -entry.task.getPriority(), entry.seq];
}

function kindRank(task: ConstructionTask): number {
  return task.getKind() === "build" ? 0 : 1;
}
