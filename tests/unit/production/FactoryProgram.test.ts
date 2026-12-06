import FactoryProgram from "@app/production/FactoryProgram";

test("FIFO программы", function () {
  const program = new FactoryProgram();

  program.add("steel");
  program.add("wire");

  expect(program.size()).toBe(2);
  expect(program.peek()!.label).toBe("сталь");
  expect(program.list().map((order) => order.label)).toEqual(["сталь", "провод"]);
});

test("снятие после завершения сохраняет порядок", function () {
  const program = new FactoryProgram();
  program.add("steel");
  program.add("wire");
  program.add("builder");

  const first = program.shift();

  expect(first!.label).toBe("сталь");
  expect(program.peek()!.label).toBe("провод");
  expect(program.list().map((order) => order.label)).toEqual(["провод", "строитель"]);
});

test("пустая программа", function () {
  const program = new FactoryProgram();

  expect(program.isEmpty()).toBe(true);
  expect(program.peek()).toBeNull();
  expect(program.shift()).toBeNull();
});

test("список — копия очереди", function () {
  const program = new FactoryProgram();
  program.add("steel");

  const list = program.list();
  list.push(program.list()[0]!);

  expect(program.size()).toBe(1);
});
