import PlannerPlacement from "@app/ai/PlannerPlacement";
import BuildingPlacement from "@app/buildings/BuildingPlacement";
import BuildingRegistry from "@app/buildings/BuildingRegistry";
import WorldMap from "@app/world/WorldMap";
import Deposit from "@app/world/Deposit";
import Point from "@app/core/Point";
import { makeBuilding } from "../../helpers/buildings";
import { makeStubPlannerWorld } from "../../helpers/planner";

function makePlacement(map: WorldMap = new WorldMap()): {
  placement: PlannerPlacement;
  map: WorldMap;
  registry: BuildingRegistry;
} {
  const registry = new BuildingRegistry();

  return { placement: new PlannerPlacement(map, new BuildingPlacement(map), registry), map, registry };
}

test("рудник встаёт на месторождение", function () {
  const { placement, map, registry } = makePlacement();
  map.addDeposit(new Deposit("iron_ore", 600, [new Point(30, 30)]));

  const spot = placement.depositSpot("iron_ore", registry.get("mine"));

  expect(spot).not.toBeNull();
  expect(spot!.equals(new Point(30, 30))).toBe(true);
});

test("здание рядом с сетью", function () {
  const { placement, map, registry } = makePlacement();
  const hq = makeBuilding("hq", 48, 48, "active");
  map.addBuilding(hq);

  const spot = placement.freeSpot(registry.get("warehouse"));

  expect(spot).not.toBeNull();
  expect(touches(spot!, registry.get("warehouse"), hq)).toBe(true);
});

test("здание рядом с планируемой дорогой", function () {
  const { placement, map, registry } = makePlacement();
  const road = makeBuilding("road", 48, 48, "planned");
  map.addBuilding(road);

  const spot = placement.freeSpot(registry.get("warehouse"));

  expect(spot).not.toBeNull();
  expect(touches(spot!, registry.get("warehouse"), road)).toBe(true);
});

test("без сети — первая свободная клетка", function () {
  const { placement, map, registry } = makePlacement();

  const spot = placement.freeSpot(registry.get("warehouse"));
  const zone = map.getStartZoneBounds();

  expect(spot).not.toBeNull();
  expect(map.isStartZone(spot!.getX(), spot!.getY())).toBe(true);
  expect(spot!.getX()).toBeGreaterThanOrEqual(zone.x);
});

test("нет места — null", function () {
  const { placement, map, registry } = makePlacement();
  fillMap(map);

  expect(placement.freeSpot(registry.get("warehouse"))).toBeNull();
});

test("порядок площадок детерминирован", function () {
  expect(spotOf()).toEqual(spotOf());
});

test("подъезд ставится к площадке", function () {
  const world = makeStubPlannerWorld();
  world.map.addDeposit(new Deposit("iron_ore", 600, [new Point(30, 30)]));
  const placement = new PlannerPlacement(world.map, world.placement, world.registry);

  const building = placement.place(world, { type: "mine", spot: new Point(30, 30) });

  expect(world.map.getBuildingAt(30, 30)).toBe(building);
  expect(world.queue.size()).toBeGreaterThan(0);
  expect(world.routes).toContain(building);
});

function spotOf(): Point | null {
  const { placement, map, registry } = makePlacement();
  map.addBuilding(makeBuilding("hq", 48, 48, "active"));

  return placement.freeSpot(registry.get("warehouse"));
}

function touches(spot: Point, definition: { getWidth(): number; getHeight(): number }, building: { getCells(): Point[] }): boolean {
  const cells = footprint(spot, definition);

  return cells.some((cell) =>
    building
      .getCells()
      .some(
        (other) =>
          Math.abs(cell.getX() - other.getX()) + Math.abs(cell.getY() - other.getY()) === 1
      )
  );
}

function footprint(
  spot: Point,
  definition: { getWidth(): number; getHeight(): number }
): Point[] {
  const cells: Point[] = [];

  for (let dy = 0; dy < definition.getHeight(); dy += 1) {
    for (let dx = 0; dx < definition.getWidth(); dx += 1) {
      cells.push(new Point(spot.getX() + dx, spot.getY() + dy));
    }
  }

  return cells;
}

function fillMap(map: WorldMap): void {
  for (let y = 0; y < map.getHeightTiles(); y += 1) {
    for (let x = 0; x < map.getWidthTiles(); x += 1) {
      map.occupy(x, y);
    }
  }
}
