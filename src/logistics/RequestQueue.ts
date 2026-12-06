import type Building from "@app/buildings/Building";
import type { ResourceType } from "@app/economy/ResourceType";
import type ConstructionTask from "@app/construction/ConstructionTask";

interface QueueEntry {
  request: LogisticsRequest;
  seq: number;
}

export class LogisticsRequest {
  private requester: Building;

  private type: ResourceType;

  private amount: number;

  private priority: number;

  private reserved: number;

  private delivered: number;

  constructor(requester: Building, type: ResourceType, amount: number, priority: number) {
    this.requester = requester;
    this.type = type;
    this.amount = Math.max(0, amount);
    this.priority = priority;
    this.reserved = 0;
    this.delivered = 0;
  }

  getRequester(): Building {
    return this.requester;
  }

  getResourceType(): ResourceType {
    return this.type;
  }

  getAmount(): number {
    return this.amount;
  }

  getPriority(): number {
    return this.priority;
  }

  getReserved(): number {
    return this.reserved;
  }

  getDelivered(): number {
    return this.delivered;
  }

  getRemaining(): number {
    return Math.max(0, this.amount - this.delivered - this.reserved);
  }

  reserve(amount: number): void {
    this.reserved += clamp(amount, this.getRemaining());
  }

  release(amount: number): void {
    this.reserved -= clamp(amount, this.reserved);
  }

  deliver(amount: number): number {
    const accepted = clamp(amount, this.amount - this.delivered);

    this.delivered += accepted;
    this.release(accepted);

    return accepted;
  }
}

function clamp(amount: number, max: number): number {
  return Math.max(0, Math.min(amount, Math.max(0, max)));
}

export default class RequestQueue {
  private entries: QueueEntry[];

  private tasks: Map<LogisticsRequest, ConstructionTask>;

  private nextSeq: number;

  constructor() {
    this.entries = [];
    this.tasks = new Map<LogisticsRequest, ConstructionTask>();
    this.nextSeq = 0;
  }

  ensure(
    task: ConstructionTask,
    type: ResourceType,
    amount: number,
    priority: number
  ): void {
    if (this.findFor(task, type)) {
      return;
    }

    const request = new LogisticsRequest(task.getBuilding(), type, amount, priority);

    this.entries.push({ request, seq: this.nextSeq });
    this.tasks.set(request, task);
    this.nextSeq += 1;
  }

  findFor(task: ConstructionTask, type: ResourceType): LogisticsRequest | null {
    return (
      this.entries
        .map((entry) => entry.request)
        .find(
          (request) =>
            this.tasks.get(request) === task && request.getResourceType() === type
        ) ?? null
    );
  }

  next(): LogisticsRequest | null {
    return this.sortedRequests()[0] ?? null;
  }

  sortedRequests(): LogisticsRequest[] {
    return this.entries.slice().sort(compareEntries).map((entry) => entry.request);
  }

  reserve(request: LogisticsRequest, amount: number): void {
    request.reserve(amount);
  }

  release(request: LogisticsRequest, amount: number): void {
    request.release(amount);
  }

  deliver(request: LogisticsRequest, amount: number): number {
    return request.deliver(amount);
  }

  removeFor(task: ConstructionTask): void {
    const removed = this.entries.filter((entry) => this.tasks.get(entry.request) === task);

    this.entries = this.entries.filter((entry) => !removed.includes(entry));
    removed.forEach((entry) => this.tasks.delete(entry.request));
  }

  remove(request: LogisticsRequest): void {
    this.entries = this.entries.filter((entry) => entry.request !== request);
    this.tasks.delete(request);
  }

  list(): LogisticsRequest[] {
    return this.sortedRequests();
  }

  size(): number {
    return this.entries.length;
  }

  isEmpty(): boolean {
    return this.entries.length === 0;
  }
}

function compareEntries(first: QueueEntry, second: QueueEntry): number {
  const priorityDiff = second.request.getPriority() - first.request.getPriority();

  return priorityDiff !== 0 ? priorityDiff : first.seq - second.seq;
}
