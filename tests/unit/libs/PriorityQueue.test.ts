import PriorityQueue from "@app/libs/PriorityQueue";

test("порядок по приоритету", function () {
  const queue = new PriorityQueue<string>();

  queue.add("second", 2);
  queue.add("first", 1);
  queue.add("third", 3);

  expect(queue.shift()).toBe("first");
  expect(queue.shift()).toBe("second");
  expect(queue.shift()).toBe("third");
});

test("стабильность равных приоритетов", function () {
  const queue = new PriorityQueue<string>();

  queue.add("first", 1);
  queue.add("second", 1);
  queue.add("third", 1);

  expect(queue.shift()).toBe("first");
  expect(queue.shift()).toBe("second");
  expect(queue.shift()).toBe("third");
});

test("стабильность при перемешивании приоритетов", function () {
  const queue = new PriorityQueue<string>();

  queue.add("a", 2);
  queue.add("b", 1);
  queue.add("c", 2);
  queue.add("d", 1);

  expect(queue.shift()).toBe("b");
  expect(queue.shift()).toBe("d");
  expect(queue.shift()).toBe("a");
  expect(queue.shift()).toBe("c");
});

test("peek не извлекает", function () {
  const queue = new PriorityQueue<string>();

  queue.add("only", 5);

  expect(queue.peek()).toBe("only");
  expect(queue.size()).toBe(1);
  expect(queue.shift()).toBe("only");
});

test("size и isEmpty", function () {
  const queue = new PriorityQueue<string>();

  expect(queue.isEmpty()).toBe(true);
  expect(queue.size()).toBe(0);

  queue.add("one", 1);

  expect(queue.isEmpty()).toBe(false);
  expect(queue.size()).toBe(1);

  queue.shift();

  expect(queue.isEmpty()).toBe(true);
});

test("пустая очередь", function () {
  const queue = new PriorityQueue<string>();

  expect(queue.shift()).toBeUndefined();
  expect(queue.peek()).toBeUndefined();
  expect(queue.isEmpty()).toBe(true);
});
