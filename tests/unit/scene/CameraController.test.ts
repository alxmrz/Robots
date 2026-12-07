import CameraController from "@app/scene/CameraController";
import gameConfig from "@app/config/gameConfig";
import { cameraStub } from "../../helpers/scene";
import type { CameraLike } from "../../helpers/scene";

interface ControllerSetup {
  camera: CameraLike;
  controller: CameraController;
}

function makeController(): ControllerSetup {
  const camera = cameraStub();
  const controller = new CameraController(camera);

  return { camera, controller };
}

test("setBounds передаёт размеры", function () {
  const { camera, controller } = makeController();

  controller.setBounds(5000, 5000);

  expect(camera.setBounds).toHaveBeenCalledWith(0, 0, 5000, 5000);
});

test("зум в пределах", function () {
  const { camera, controller } = makeController();

  for (let index = 0; index < 100; index += 1) {
    controller.zoomIn();
  }
  expect(camera.zoom).toBe(gameConfig.camera.maxZoom);

  for (let index = 0; index < 100; index += 1) {
    controller.zoomOut();
  }
  expect(camera.zoom).toBe(gameConfig.camera.minZoom);
});

test("зум по шагу", function () {
  const { camera, controller } = makeController();

  controller.zoomIn();

  expect(camera.zoom).toBe(1 + gameConfig.camera.zoomStep);
});

test("panBy смещает камеру", function () {
  const { camera, controller } = makeController();

  controller.panBy(10, -20);

  expect(camera.scrollX).toBe(10);
  expect(camera.scrollY).toBe(-20);
});

test("centerOn ставит в центр экрана точку карты", function () {
  const { camera, controller } = makeController();

  controller.centerOn(1000, 800);

  expect(camera.scrollX).toBe(1000 - gameConfig.viewport.widthPx / 2);
  expect(camera.scrollY).toBe(800 - gameConfig.viewport.heightPx / 2);
});
