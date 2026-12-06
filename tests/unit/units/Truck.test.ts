import Truck from "@app/units/Truck";
import Point from "@app/core/Point";
import WorldMap from "@app/world/WorldMap";
import gameConfig from "@app/config/gameConfig";
import { makeBuilding } from "../../helpers/buildings";
import type { TruckJob } from "@app/units/Truck";

const map = new WorldMap();

function makeTruck(cell = new Point(50, 50)): Truck {
  return new Truck(map, cell);
}

function makeJob(): TruckJob {
  return {
    request: null,
    type: "stone",
    source: makeBuilding("warehouse", 10, 10),
    target: makeBuilding("warehouse", 20, 20),
    amount: 10,
  };
}

test("новая ёмкость и состояние", function () {
  const truck = makeTruck();

  expect(truck.getCapacity()).toBe(gameConfig.units.truckCapacity);
  expect(truck.getState()).toBe("idle");
  expect(truck.getCargo()).toBeNull();
  expect(truck.getJob()).toBeNull();
  expect(truck.isBusy()).toBe(false);
});

test("свободный грузовик берёт работу", function () {
  const truck = makeTruck();
  const job = makeJob();

  expect(truck.assignJob(job)).toBe(true);
  expect(truck.getJob()).not.toBeNull();
  expect(truck.getState()).toBe("idle");
  expect(truck.isBusy()).toBe(true);
});

test("занятый не берёт вторую работу", function () {
  const truck = makeTruck();
  truck.assignJob(makeJob());

  expect(truck.assignJob(makeJob())).toBe(false);
});

test("погрузка длится игровое время", function () {
  const truck = makeTruck();
  truck.assignJob(makeJob());
  truck.setPickupPath([new Point(50, 50)]);
  truck.arriveAtPickup();

  expect(truck.getState()).toBe("loading");
  expect(truck.isLoadingDone()).toBe(false);

  truck.update(truck.loadMillis() - 1);
  expect(truck.isLoadingDone()).toBe(false);

  truck.update(1);
  expect(truck.isLoadingDone()).toBe(true);
});

test("выгрузка освобождает грузовик", function () {
  const truck = makeTruck();
  truck.assignJob(makeJob());
  truck.arriveAtDelivery();

  expect(truck.getState()).toBe("unloading");
  truck.update(truck.unloadMillis());
  expect(truck.isUnloadingDone()).toBe(true);

  truck.finishUnloading();
  expect(truck.getState()).toBe("idle");
  expect(truck.getCargo()).toBeNull();
});

test("груз не больше ёмкости", function () {
  const truck = makeTruck();

  expect(truck.takeCargo("stone", truck.getCapacity() + 100)).toBe(truck.getCapacity());
  expect(truck.getCargo()).toStrictEqual({ type: "stone", amount: truck.getCapacity() });
});

test("снимок содержит состояние и груз", function () {
  const truck = makeTruck();
  truck.assignJob(makeJob());
  truck.takeCargo("stone", 7);
  const info = truck.getInfo();

  expect(info.type).toBe("truck");
  expect(info.state).toBe("idle");
  expect(info.cargoType).toBe("stone");
  expect(info.cargoAmount).toBe(7);
});

test("нулевое время не тикает", function () {
  const truck = makeTruck();
  truck.assignJob(makeJob());
  truck.arriveAtPickup();

  truck.update(0);

  expect(truck.isLoadingDone()).toBe(false);
});

test("clearJob обнуляет рейс", function () {
  const truck = makeTruck();
  truck.assignJob(makeJob());
  truck.takeCargo("stone", 5);

  truck.clearJob();

  expect(truck.getJob()).toBeNull();
  expect(truck.getCargo()).toBeNull();
  expect(truck.getState()).toBe("idle");
  expect(truck.isBusy()).toBe(false);
});

test("смена состояний рейса", function () {
  const truck = makeTruck();

  truck.assignJob(makeJob());
  truck.setPickupPath([new Point(50, 50), new Point(51, 50)]);
  expect(truck.getState()).toBe("to_pickup");

  truck.update(1000);
  expect(truck.hasArrived()).toBe(true);
  truck.arriveAtPickup();
  expect(truck.getState()).toBe("loading");

  truck.setDeliveryPath([new Point(51, 50), new Point(52, 50)]);
  expect(truck.getState()).toBe("to_delivery");

  truck.update(1000);
  truck.arriveAtDelivery();
  expect(truck.getState()).toBe("unloading");
});

test("снимок без груза — пустые поля", function () {
  const truck = makeTruck();
  const info = truck.getInfo();

  expect(info.cargoType).toBe("");
  expect(info.cargoAmount).toBe(0);
});

test("рейс по дороге быстрее", function () {
  const roadMap = new WorldMap();
  const road = makeBuilding("road", 0, 0);
  roadMap.addBuilding(road);
  roadMap.applyBuildingPassage(road);
  const truck = new Truck(roadMap, new Point(0, 0));

  truck.setPickupPath([new Point(0, 0), new Point(1, 0)]);

  expect(truck.currentTravelMultiplier()).toBe(gameConfig.world.roadSpeedMultiplier);
  expect(truck.distanceFor(100)).toBe(
    (gameConfig.units.speedPxPerSecond * 100 * gameConfig.world.roadSpeedMultiplier) / 1000
  );

  truck.update(100);

  expect(truck.getPixelPosition().getX()).toBeGreaterThan(0);
});
