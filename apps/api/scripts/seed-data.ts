import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Db } from "../src/db/client";
import { insertEvalRun, listEvalRuns, type NewEvalRun } from "../src/db/queries";

export const LATEST_RUN_FILE = fileURLToPath(new URL("../evals/latest-run.json", import.meta.url));

/**
 * Demo data is the latest real eval run (evals/latest-run.json, written by
 * `npm run eval -- --mode live --save`). Nothing is invented: if the file is
 * missing, the database stays empty.
 */
export async function seedDemoData(db: Db): Promise<boolean> {
  if (!existsSync(LATEST_RUN_FILE)) return false;
  if ((await listEvalRuns(db, 1)).length) return false;
  const run = JSON.parse(readFileSync(LATEST_RUN_FILE, "utf-8")) as NewEvalRun;
  await insertEvalRun(db, run);
  return true;
}
