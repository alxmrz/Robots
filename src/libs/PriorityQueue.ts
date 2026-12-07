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

    if (last && !this.isEmpty()) {
      this.heap[0] = last;
      this.bubbleDown(0);
    }
  }

  private nodeAt(index: number): QueueNode<T> | undefined {
    return this.heap[index];
  }

  private bubbleUp(index: number): void {
    if (index === 0) {
      return;
    }

    const parentIndex = this.parentIndex(index);
    if (!this.isBeforeAt(index, parentIndex)) {
      return;
    }

    this.swap(index, parentIndex);
    this.bubbleUp(parentIndex);
  }

  private bubbleDown(index: number): void {
    const smallest = this.smallestChildIndex(index);
    if (smallest === -1) {
      return;
    }

    if (!this.isBeforeAt(smallest, index)) {
      return;
    }

    this.swap(index, smallest);
    this.bubbleDown(smallest);
  }

  private smallestChildIndex(index: number): number {
    const left = index * 2 + 1;
    const right = index * 2 + 2;

    if (left >= this.heap.length) {
      return -1;
    }

    if (right >= this.heap.length) {
      return left;
    }

    return this.pickSmaller(left, right);
  }

  private pickSmaller(left: number, right: number): number {
    return this.isBeforeAt(left, right) ? left : right;
  }

  private isBeforeAt(first: number, second: number): boolean {
    return this.isBefore(this.requireNode(first), this.requireNode(second));
  }

  private requireNode(index: number): QueueNode<T> {
    const node = this.heap[index];

    if (!node) {
      throw new Error(`нет узла очереди с индексом ${index}`);
    }

    return node;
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
