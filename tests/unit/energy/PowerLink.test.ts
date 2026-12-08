import PowerLink from "@app/energy/PowerLink";
import { makeBuilding } from "../../helpers/buildings";

function link(first: ReturnType<typeof makeBuilding>, second: ReturnType<typeof makeBuilding>): PowerLink {
  return new PowerLink(first, second);
}

test("связь в десять клеток допустима", function () {
  const first = makeBuilding("powerLine", 10, 10);
  const second = makeBuilding("powerLine", 20, 10);
  const connection = link(first, second);

  expect(connection.getLengthTiles()).toBe(10);
  expect(connection.isValid()).toBe(true);
});

test("связь в одиннадцать клеток недопустима", function () {
  const first = makeBuilding("powerLine", 10, 10);
  const second = makeBuilding("powerLine", 21, 10);
  const connection = link(first, second);

  expect(connection.getLengthTiles()).toBe(11);
  expect(connection.isValid()).toBe(false);
});

test("диагональный пролёт допустим", function () {
  const first = makeBuilding("powerLine", 10, 10);
  const second = makeBuilding("powerLine", 16, 18);
  const connection = link(first, second);

  expect(connection.getLengthTiles()).toBe(10);
  expect(connection.isValid()).toBe(true);
});

test("связь с разрушенным концом недействительна", function () {
  const first = makeBuilding("powerLine", 10, 10);
  const second = makeBuilding("powerLine", 14, 10);
  second.setState("destroyed");

  expect(link(first, second).isValid()).toBe(false);
});

test("длина не зависит от порядка концов", function () {
  const first = makeBuilding("powerLine", 10, 10);
  const second = makeBuilding("powerLine", 18, 14);

  expect(link(first, second).getLengthTiles()).toBe(link(second, first).getLengthTiles());
});

test("связь узнаёт свои концы и отдаёт второй", function () {
  const first = makeBuilding("powerLine", 10, 10);
  const second = makeBuilding("powerPlant", 12, 10);
  const connection = link(first, second);

  expect(connection.getFirst()).toBe(first);
  expect(connection.getSecond()).toBe(second);
  expect(connection.connects(first)).toBe(true);
  expect(connection.connects(second)).toBe(true);
  expect(connection.other(first)).toBe(second);
  expect(connection.other(second)).toBe(first);
});

test("чужое здание не в связи", function () {
  const first = makeBuilding("powerLine", 10, 10);
  const second = makeBuilding("powerLine", 12, 10);
  const stranger = makeBuilding("powerLine", 30, 30);
  const connection = link(first, second);

  expect(connection.connects(stranger)).toBe(false);
  expect(() => connection.other(stranger)).toThrow();
});
