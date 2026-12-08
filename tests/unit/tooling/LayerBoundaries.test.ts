import { readdirSync, readFileSync } from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "../../..");
const SOURCE_ROOT = path.join(ROOT, "src");

const DOMAIN_DIRECTORIES = [
  "ai",
  "buildings",
  "config",
  "construction",
  "core",
  "economy",
  "energy",
  "god",
  "libs",
  "logistics",
  "pathfinding",
  "production",
  "units",
  "world",
];
const ADAPTER_DIRECTORIES = ["scene", "components"];

const ENGINE_IMPORT = /from\s+["'](phaser|vue|@app\/scene|@app\/components)/;

function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);

    return entry.isDirectory() ? listFiles(fullPath) : [fullPath];
  });
}

function sourceFiles(directories: string[]): string[] {
  return directories.flatMap((name) => listFiles(path.join(SOURCE_ROOT, name)));
}

function importsEngine(filePath: string): boolean {
  return ENGINE_IMPORT.test(readFileSync(filePath, "utf8"));
}

function relative(filePath: string): string {
  return path.relative(ROOT, filePath);
}

test("доменные модули не импортируют Phaser и Vue", function () {
  const violations = sourceFiles(DOMAIN_DIRECTORIES).filter(importsEngine);

  expect(violations.map(relative)).toEqual([]);
});

test("адаптеры сцены и интерфейса используют Phaser/Vue", function () {
  const adapters = sourceFiles(ADAPTER_DIRECTORIES);
  const engineUsers = adapters.filter(importsEngine).map(relative);

  expect(adapters.length).toBeGreaterThan(0);
  expect(engineUsers.length).toBeGreaterThan(0);
  expect(engineUsers.some((file) => file.endsWith("Level.ts"))).toBe(true);
  expect(engineUsers.some((file) => file.endsWith("useGame.ts"))).toBe(true);
});

test("домен не запрашивает карту", function () {
  const domainFiles = sourceFiles(["ai", "god"]);
  const mapUsers = domainFiles.filter((filePath) =>
    readFileSync(filePath, "utf8").includes("getMap()")
  );

  expect(domainFiles.length).toBeGreaterThan(0);
  expect(mapUsers.map(relative)).toEqual([]);
});
