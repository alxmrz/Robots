interface QueueNode<T> {
  item: T;
  priority: number;
  seq: number;
}

/**
 * Бинарная куча по приоритету с FIFO-порядком для равных приоритетов.
 * Используется поиском пути и очередями задач, которым нужен быстрый минимум.
 */
export default class PriorityQueue<T> {
  private heap: QueueNode<T>[];

  private sequence: number;

  public constructor() {
    this.heap = [];
    this.sequence = 0;
  }

  public add(item: T, priority: number): void {
    const node = { item, priority, seq: this.sequence };
    this.sequence += 1;
    this.heap.push(node);
    this.bubbleUp(this.heap.length - 1);
  }

  public shift(): T | undefined {
    const root = this.nodeAt(0);

    if (!root) {
      return undefined;
    }

    this.removeRoot();

    return root.item;
  }

  public peek(): T | undefined {
    return this.nodeAt(0)?.item;
  }

  public size(): number {
    return this.heap.length;
  }

  public isEmpty(): boolean {
    return this.heap.length === 0;
  }

  private removeRoot(): void {
    const last = this.heap.pop();

    if (this.hasReplacement(last)) {
      this.heap[0] = last as QueueNode<T>;
      this.bubbleDown(0);
    }
  }

  private hasReplacement(last: QueueNode<T> | undefined): boolean {
    return last !== undefined && !this.isEmpty();
  }

  private nodeAt(index: number): QueueNode<T> | undefined {
    return this.heap[index];
  }

  private bubbleUp(index: number): void {
    if (index === 0) {
      return;
    }

    const parentIndex = this.parentIndex(index);

    this.swapUpIfNeeded(index, parentIndex);
  }

  private swapUpIfNeeded(index: number, parentIndex: number): void {
    if (this.isBeforeAt(index, parentIndex)) {
      this.swap(index, parentIndex);
      this.bubbleUp(parentIndex);
    }
  }

  private bubbleDown(index: number): void {
    const smallest = this.smallestChildIndex(index);

    if (this.shouldSinkTo(index, smallest)) {
      this.swap(index, smallest);
      this.bubbleDown(smallest);
    }
  }

  private shouldSinkTo(index: number, smallest: number): boolean {
    return smallest !== -1 && this.isBeforeAt(smallest, index);
  }

  private smallestChildIndex(index: number): number {
    const left = index * 2 + 1;
    const right = index * 2 + 2;

    return this.isOutside(left) ? -1 : this.childOf(left, right);
  }

  private childOf(left: number, right: number): number {
    return this.isOutside(right) ? left : this.pickSmaller(left, right);
  }

  private isOutside(index: number): boolean {
    return index >= this.heap.length;
  }

  private pickSmaller(left: number, right: number): number {
    return this.isBeforeAt(left, right) ? left : right;
  }

  private isBeforeAt(first: number, second: number): boolean {
    return this.isBefore(this.requireNode(first), this.requireNode(second));
  }

  private requireNode(index: number): QueueNode<T> {
    return this.heap[index] as QueueNode<T>;
  }

  private isBefore(first: QueueNode<T>, second: QueueNode<T>): boolean {
    if (first.priority !== second.priority) {
      return first.priority < second.priority;
    }

    return first.seq < second.seq;
  }

  private parentIndex(index: number): number {
    return Math.floor((index - 1) / 2);
  }

  private swap(first: number, second: number): void {
    const temp = this.requireNode(first);

    this.heap[first] = this.requireNode(second);
    this.heap[second] = temp;
  }
}
