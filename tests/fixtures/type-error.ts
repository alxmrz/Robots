import { missingExport } from "./does-not-exist";

const answer: number = "not a number";

export function broken(value: number): string {
  return value + missingExport;
}
