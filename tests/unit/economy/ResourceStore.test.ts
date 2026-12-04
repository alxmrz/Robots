import ResourceStore from "@app/economy/ResourceStore";

function makeStore(): ResourceStore {
  return new ResourceStore(1000);
}

test("пустой склад", function () {
  const store = makeStore();

  expect(store.getAmount("stone")).toBe(0);
  expect(store.getAmount("steel")).toBe(0);
  expect(store.getUsed()).toBe(0);
  expect(store.getFree()).toBe(1000);
  expect(store.getCapacity()).toBe(1000);
});

test("добавление в пределах ёмкости", function () {
  const store = makeStore();
  store.add("stone", 500);

  expect(store.add("stone", 300)).toBe(true);
  expect(store.getUsed()).toBe(800);
});

test("переполнение отклоняется", function () {
  const store = makeStore();
  store.add("stone", 900);

  expect(store.add("steel", 200)).toBe(false);
  expect(store.getUsed()).toBe(900);
  expect(store.getAmount("steel")).toBe(0);
});

test("ровно до ёмкости", function () {
  const store = makeStore();
  store.add("stone", 900);

  expect(store.add("steel", 100)).toBe(true);
  expect(store.getFree()).toBe(0);
});

test("списание при достатке", function () {
  const store = makeStore();
  store.add("stone", 100);

  expect(store.remove("stone", 40)).toBe(true);
  expect(store.getAmount("stone")).toBe(60);
});

test("списание при нехватке", function () {
  const store = makeStore();
  store.add("steel", 30);

  expect(store.remove("steel", 50)).toBe(false);
  expect(store.getAmount("steel")).toBe(30);
});

test("нулевые и отрицательные", function () {
  const store = makeStore();
  store.add("stone", 10);

  expect(store.add("stone", 0)).toBe(false);
  expect(store.add("stone", -5)).toBe(false);
  expect(store.remove("stone", 0)).toBe(false);
  expect(store.remove("stone", -5)).toBe(false);
  expect(store.getAmount("stone")).toBe(10);
});

test("снимок getInfo", function () {
  const store = makeStore();
  store.add("stone", 250);
  store.add("steel", 80);
  const info = store.getInfo();

  expect(info.amounts.stone).toBe(250);
  expect(info.amounts.steel).toBe(80);
  expect(info.used).toBe(330);
  expect(info.free).toBe(670);
  expect(info.capacity).toBe(1000);
});

test("по умолчанию ёмкость из конфига", function () {
  const store = new ResourceStore();

  expect(store.getCapacity()).toBe(1000);
});
