import type ConstructionTask from "@app/construction/ConstructionTask";

interface QueueEntry {
  task: ConstructionTask;
  seq: number;
}

export default class ConstructionQueue {
  private entries: QueueEntry[];

  private nextSeq: number;

  public constructor() {
    this.entries = [];
    this.nextSeq = 0;
  }

  public add(task: ConstructionTask): void {
    this.entries.push({ task, seq: this.nextSeq });
    this.nextSeq += 1;
  }

  public next(): ConstructionTask | null {
    const entry = this.sortedEntries().shift();

    if (!entry) {
      return null;
    }

    this.removeEntry(entry);

    return entry.task;
  }

  public nextReady(): ConstructionTask | null {
    const entry = this.sortedEntries().find((candidate) => candidate.task.isReady());

    if (!entry) {
      return null;
    }

    this.removeEntry(entry);

    return entry.task;
  }

  private sortedEntries(): QueueEntry[] {
    return this.entries.slice().sort(compareEntries);
  }

  private removeEntry(entry: QueueEntry): void {
    this.entries = this.entries.filter((candidate) => candidate !== entry);
  }

  public list(): ConstructionTask[] {
    return this.sortedEntries().map((entry) => entry.task);
  }

  public remove(task: ConstructionTask): void {
    this.entries = this.entries.filter((entry) => entry.task !== task);
  }

  public has(task: ConstructionTask): boolean {
    return this.entries.some((entry) => entry.task === task);
  }

  public size(): number {
    return this.entries.length;
  }

  public isEmpty(): boolean {
    return this.entries.length === 0;
  }
}

function compareEntries(first: QueueEntry, second: QueueEntry): number {
  const kind = compareKind(first, second);

  return kind !== 0 ? kind : compareRest(first, second);
}

function compareRest(first: QueueEntry, second: QueueEntry): number {
  const priority = comparePriority(first, second);

  return priority !== 0 ? priority : first.seq - second.seq;
}

function compareKind(first: QueueEntry, second: QueueEntry): number {
  return kindRank(first.task) - kindRank(second.task);
}

function comparePriority(first: QueueEntry, second: QueueEntry): number {
  return second.task.getPriority() - first.task.getPriority();
}

function kindRank(task: ConstructionTask): number {
  return task.getKind() === "demolish" ? 2 : buildOrRepairRank(task);
}

function buildOrRepairRank(task: ConstructionTask): number {
  return task.getKind() === "build" ? 0 : 1;
}
