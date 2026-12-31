/**
 * `keeper commit` sends the paths listed in $KEEPER_AUTHORSHIP_SINK. They leave
 * the file only once keeperd has made the commit, so a retry sends them again.
 */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDoorHandlers } from "../guest-room/protocol.ts";

let dir = "";
let sink = "";
let server: { stop: () => void } | undefined;
let claims: unknown[] = [];
let onCommit: () => void = () => {};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "keeper-sink-"));
  sink = join(dir, "sink");
  claims = [];
  server = Bun.listen({
    unix: join(dir, "k.sock"),
    socket: createDoorHandlers("keeper", {
      commit: (p) => {
        claims.push((p as { authorship?: unknown }).authorship);
        onCommit();
        return { commit: "abc123" };
      },
    }, () => {}),
  });
});

afterEach(() => {
  server?.stop();
  rmSync(dir, { recursive: true, force: true });
});

/** Run the real CLI, as an agent in a box would. */
async function keeperCommit(): Promise<number> {
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "../lib/keeper.ts"), "commit", ".", "msg"], {
    env: {
      ...process.env,
      KEEPERD_HOST: "",
      KEEPERD_SOCK: join(dir, "k.sock"),
      KEEPER_AUTHORSHIP_SINK: sink,
      KEEPER_AUTHORSHIP_MODEL: "",
    },
    stdout: "ignore",
    stderr: "ignore",
  });
  return await child.exited;
}

test("a failed commit keeps the claim, and the retry sends it", async () => {
  writeFileSync(sink, "b.ts\na.ts\n");
  onCommit = () => { throw new Error("nothing staged"); };
  expect(await keeperCommit()).toBe(1);
  expect(readFileSync(sink, "utf-8")).toBe("b.ts\na.ts\n");

  onCommit = () => {};
  expect(await keeperCommit()).toBe(0);
  expect(claims).toEqual([{ aiAuthored: ["a.ts", "b.ts"] }, { aiAuthored: ["a.ts", "b.ts"] }]);
  expect(readFileSync(sink, "utf-8")).toBe("");
});

test("a path added while the commit runs is kept for the next one", async () => {
  writeFileSync(sink, "a.ts\n");
  onCommit = () => appendFileSync(sink, "later.ts\n");
  expect(await keeperCommit()).toBe(0);
  expect(readFileSync(sink, "utf-8")).toBe("later.ts\n");
});
