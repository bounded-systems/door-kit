/**
 * The help of lib/spawn.ts offers `spawn <room>` and `spawn <room> --repo PATH`.
 * These run the real CLI against a stand-in launcherd that records each launch.
 */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDoorHandlers } from "../guest-room/protocol.ts";

let dir = "";
let server: { stop: () => void } | undefined;
let launches: { room?: unknown; repo?: unknown }[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "spawn-cli-"));
  launches = [];
  server = Bun.listen({
    unix: join(dir, "l.sock"),
    socket: createDoorHandlers("launcherd", {
      launch: (p) => {
        const { room, repo } = p as { room?: unknown; repo?: unknown };
        launches.push({ room, repo });
        return { launchId: "launch-1", pid: 1 };
      },
      list: () => ({ launches: [] }),
    }, () => {}),
  });
});

afterEach(() => {
  server?.stop();
  rmSync(dir, { recursive: true, force: true });
});

async function run(...args: string[]): Promise<{ code: number; out: string }> {
  const child = Bun.spawn([process.execPath, join(import.meta.dir, "../lib/spawn.ts"), ...args], {
    env: { ...process.env, LAUNCHERD_SOCK: join(dir, "l.sock") },
    stdout: "pipe",
    stderr: "ignore",
  });
  const out = await new Response(child.stdout).text();
  return { code: await child.exited, out };
}

test("`spawn <room>` spawns that room", async () => {
  const { code, out } = await run("dev");
  expect(launches).toEqual([{ room: "dev", repo: undefined }]);
  expect(out).toContain("spawned launch-1");
  expect(code).toBe(0);
});

test("`spawn <room> --repo PATH` passes the repo", async () => {
  expect((await run("dev", "--repo", "/work")).code).toBe(0);
  expect(launches).toEqual([{ room: "dev", repo: "/work" }]);
});

test("`spawn spawn <room>` still works", async () => {
  expect((await run("spawn", "dev", "--repo", "/work")).code).toBe(0);
  expect(launches).toEqual([{ room: "dev", repo: "/work" }]);
});

test("asking for help, or naming no room, spawns nothing", async () => {
  for (const [args, code] of [
    [[], 1],
    [["help"], 1],
    [["--repo", "/work"], 1],
    [["--help"], 0],
    [["-h"], 0],
    [["dev", "--help"], 1],
  ] as [string[], number][]) {
    const result = await run(...args);
    expect(result.out).toContain("Usage:");
    expect(result.code).toBe(code);
  }
  expect((await run("ps")).out).toContain("no running boxes");
  expect(launches).toEqual([]);
});
