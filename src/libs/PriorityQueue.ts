interface QueueNode<T> {
  item: T;
  priority: number;
  seq: number;
}

export default class PriorityQueue<T> {
  heap: QueueNode<T>[];

  sequence: number;

  constructor() {
    this.heap = [];
    this.sequence = 0;
  }

  add(item: T, priority: number): void {
    const node = { item, priority, seq: this.sequence };
    this.sequence += 1;
    this.heap.push(node);
    this.bubbleUp(this.heap.length - 1);
  }

  shift(): T | undefined {
    if (this.isEmpty()) {
      return undefined;
    }

    const root = this.heap[0]!;
    const last = this.heap.pop()!;

    if (!this.isEmpty()) {
      this.heap[0] = last;
      this.bubbleDown(0);
    }

    return root.item;
  }

  peek(): T | undefined {
    if (this.isEmpty()) {
      return undefined;
    }

    return this.heap[0]!.item;
  }

  size(): number {
    return this.heap.length;
  }

  isEmpty(): boolean {
    return this.heap.length === 0;
  }

  bubbleUp(index: number): void {
    if (index === 0) {
      return;
    }

    const parentIndex = this.parentIndex(index);
    if (!this.isBefore(this.heap[index]!, this.heap[parentIndex]!)) {
      return;
    }

    this.swap(index, parentIndex);
    this.bubbleUp(parentIndex);
  }

  bubbleDown(index: number): void {
    const smallest = this.smallestChildIndex(index);
    if (smallest === -1) {
      return;
    }

    if (!this.isBefore(this.heap[smallest]!, this.heap[index]!)) {
      return;
    }

    this.swap(index, smallest);
    this.bubbleDown(smallest);
  }

  smallestChildIndex(index: number): number {
    const left = index * 2 + 1;
    const right = index * 2 + 2;

    if (left >= this.heap.length) {
      return -1;
    }

    if (right >= this.heap.length) {
      return left;
    }

    return this.isBefore(this.heap[left]!, this.heap[right]!) ? left : right;
  }

  isBefore(first: QueueNode<T>, second: QueueNode<T>): boolean {
    if (first.priority !== second.priority) {
      return first.priority < second.priority;
    }

    return first.seq < second.seq;
  }

  parentIndex(index: number): number {
    return Math.floor((index - 1) / 2);
  }

  swap(first: number, second: number): void {
    const temp = this.heap[first]!;
    this.heap[first] = this.heap[second]!;
    this.heap[second] = temp;
  }
}
