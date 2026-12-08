import { readdirSync, readFileSync } from "fs";
import path from "path";

const ROOT = path.resolve(__dirname, "../../..");
const SOURCE_ROOT = path.join(ROOT, "src");
const TESTS_ROOT = path.join(ROOT, "tests");

interface PackageJson {
  scripts: Record<string, string>;
  jest: {
    moduleFileExtensions: string[];
    collectCoverageFrom: string[];
    coverageThreshold: {
      global: Record<string, number>;
    };
  };
}

interface TsConfig {
  compilerOptions: Record<string, unknown>;
  include: string[];
  exclude: string[];
}

function listFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);

    return entry.isDirectory() ? listFiles(fullPath) : [fullPath];
  });
}

function relative(filePath: string): string {
  return path.relative(ROOT, filePath);
}

function readPackage(): PackageJson {
  return JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")) as PackageJson;
}

function readTsConfig(): TsConfig {
  const raw = readFileSync(path.join(ROOT, "tsconfig.json"), "utf8")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("//"))
    .join("\n");

  return JSON.parse(raw) as TsConfig;
}

test("нет JavaScript-модулей в исходниках и тестах", function () {
  const javascriptFiles = [...listFiles(SOURCE_ROOT), ...listFiles(TESTS_ROOT)].filter(
    (filePath) => path.extname(filePath) === ".js"
  );

  expect(javascriptFiles.map(relative)).toEqual([]);
});

test('все Vue-компоненты объявляют lang="ts"', function () {
  const components = listFiles(SOURCE_ROOT).filter((filePath) => filePath.endsWith(".vue"));

  expect(components.length).toBeGreaterThan(0);
  components.forEach((filePath) => {
    const content = readFileSync(filePath, "utf8");

    expect({ file: relative(filePath), typed: /<script setup lang="ts">/.test(content) }).toEqual({
      file: relative(filePath),
      typed: true,
    });
  });
});

test("tsconfig включает строгий режим и пути @app", function () {
  const config = readTsConfig();
  const options = config.compilerOptions;

  expect(options.strict).toBe(true);
  expect(options.noUncheckedIndexedAccess).toBe(true);
  expect(options.noImplicitAny).not.toBe(false);
  expect(options.isolatedModules).toBe(true);
  expect(options.paths).toEqual({ "@app/*": ["src/*"] });
  expect(config.include).toEqual(
    expect.arrayContaining(["src/**/*.ts", "src/**/*.vue", "tests/**/*.ts"])
  );
  expect(config.exclude).toEqual(expect.arrayContaining(["tests/fixtures/**"]));
});

test("скрипты сборки и тестов запускают typecheck", function () {
  const { scripts } = readPackage();

  expect(scripts.typecheck).toContain("vue-tsc --noEmit");
  expect(scripts["typecheck:watch"]).toContain("--watch");

  ["build", "tests", "tests-coverage"].forEach((name) => {
    expect({ name, runsTypecheck: scripts[name]?.includes("typecheck") }).toEqual({
      name,
      runsTypecheck: true,
    });
  });
});

test("покрытие считается по .ts и держит порог 100", function () {
  const { jest } = readPackage();

  expect(jest.collectCoverageFrom).toEqual(["src/**/*.ts"]);
  expect(jest.coverageThreshold.global).toMatchObject({
    statements: 100,
    branches: 100,
    functions: 100,
    lines: 100,
  });
});

test("порог покрытия не ниже 100", function () {
  const { jest } = readPackage();
  const threshold = jest.coverageThreshold.global;

  ["statements", "branches", "functions", "lines"].forEach((metric) => {
    expect(threshold[metric]).toBeGreaterThanOrEqual(100);
  });
});

test("предел сложности 2 в линтере", function () {
  const lintConfig = readFileSync(path.join(ROOT, "eslint.config.mjs"), "utf8");

  expect(lintConfig).toMatch(/const COMPLEXITY_LIMIT = 2;/);
});

test("jest трансформирует .ts", function () {
  const { jest } = readPackage();
  const babelConfig = readFileSync(path.join(ROOT, "babel.config.js"), "utf8");

  expect(jest.moduleFileExtensions).toEqual(expect.arrayContaining(["ts", "tsx"]));
  expect(babelConfig).toContain("@babel/preset-typescript");
});

test("Makefile проверяет типы перед модульными тестами", function () {
  const makefile = readFileSync(path.join(ROOT, "Makefile"), "utf8");

  expect(makefile).toMatch(/tests-unit:\n\t[^\n]*typecheck/);
  expect(makefile).toMatch(/tests-coverage:\n\t[^\n]*typecheck/);
});
