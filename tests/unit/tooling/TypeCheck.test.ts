import { execFileSync } from "child_process";
import path from "path";

interface CompileResult {
  status: number;
  output: string;
}

const ROOT = path.resolve(__dirname, "../../..");
const TSC = path.join(ROOT, "node_modules", "typescript", "bin", "tsc");
const FIXTURES = path.join(ROOT, "tests", "fixtures");

function compile(fileName: string): CompileResult {
  try {
    const output = execFileSync(
      process.execPath,
      [
        TSC,
        "--noEmit",
        "--strict",
        "--target",
        "ES2022",
        "--module",
        "ESNext",
        "--moduleResolution",
        "Bundler",
        path.join(FIXTURES, fileName),
      ],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    );

    return { status: 0, output };
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };

    return {
      status: failure.status ?? 1,
      output: `${failure.stdout ?? ""}${failure.stderr ?? ""}`,
    };
  }
}

test("tsc принимает корректный файл", function () {
  const result = compile("type-ok.ts");

  expect(result.status).toBe(0);
});

test("tsc отклоняет файл с типовой ошибкой", function () {
  const result = compile("type-error.ts");

  expect(result.status).not.toBe(0);
});

test("ошибка импорта называется в выводе", function () {
  const result = compile("type-error.ts");

  expect(result.output).toContain("type-error.ts");
});
