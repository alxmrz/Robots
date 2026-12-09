// Проверяет инварианты языка и инструментов, которые нельзя выразить конфигом линтера:
// строгий tsconfig, typecheck в скриптах и состав покрытия.
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readJson(relativePath) {
  return JSON.parse(readFileSync(path.join(ROOT, relativePath), "utf8"));
}

function readText(relativePath) {
  return readFileSync(path.join(ROOT, relativePath), "utf8");
}

function checkTsConfig() {
  const raw = readText("tsconfig.json")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("//"))
    .join("\n");
  const config = JSON.parse(raw);
  const options = config.compilerOptions;
  const problems = [];

  if (options.strict !== true) {
    problems.push("tsconfig: strict должен быть true");
  }
  if (options.noUncheckedIndexedAccess !== true) {
    problems.push("tsconfig: noUncheckedIndexedAccess должен быть true");
  }
  if (options.isolatedModules !== true) {
    problems.push("tsconfig: isolatedModules должен быть true");
  }
  if (options.noImplicitAny === false) {
    problems.push("tsconfig: noImplicitAny нельзя выключать");
  }
  ["src/**/*.ts", "src/**/*.vue", "tests/**/*.ts"].forEach((pattern) => {
    if (!config.include.includes(pattern)) {
      problems.push(`tsconfig: include должен содержать ${pattern}`);
    }
  });

  return problems;
}

function checkScriptsRunTypecheck() {
  const { scripts } = readJson("package.json");
  const problems = [];

  if (!String(scripts.typecheck).includes("vue-tsc --noEmit")) {
    problems.push("package.json: typecheck должен запускать vue-tsc --noEmit");
  }
  if (!String(scripts["typecheck:watch"]).includes("--watch")) {
    problems.push("package.json: typecheck:watch должен включать --watch");
  }
  ["build", "tests", "tests-coverage"].forEach((name) => {
    if (!String(scripts[name]).includes("typecheck")) {
      problems.push(`package.json: скрипт ${name} должен запускать typecheck`);
    }
  });
  ["tests-unit", "tests-coverage"].forEach((name) => {
    if (!targetRunsTypecheck(readText("Makefile"), scripts, name)) {
      problems.push(`Makefile: цель ${name} должна запускать typecheck`);
    }
  });

  return problems;
}

function targetRunsTypecheck(makefile, scripts, name) {
  const match = new RegExp(`^${name}:\\n((?:\\t[^\\n]*\\n?)+)`, "m").exec(makefile);
  if (!match) {
    return false;
  }
  if (match[1].includes("typecheck")) {
    return true;
  }
  return Array.from(match[1].matchAll(/\brun ([\w:-]+)/g), (invocation) => invocation[1]).some(
    (scriptName) => String(scripts[scriptName]).includes("typecheck"),
  );
}

function checkCoverageSources() {
  const { jest } = readJson("package.json");
  const problems = [];

  if (JSON.stringify(jest.collectCoverageFrom) !== JSON.stringify(["src/**/*.ts"])) {
    problems.push("jest: collectCoverageFrom должен быть ровно src/**/*.ts");
  }

  return problems;
}

const problems = [
  ...checkTsConfig(),
  ...checkScriptsRunTypecheck(),
  ...checkCoverageSources(),
];

problems.forEach((problem) => process.stdout.write(`${problem}\n`));

if (problems.length > 0) {
  process.exitCode = 1;
}
