/**
 * With no variable naming a socket, each client must find its daemon where the
 * daemon listens by default. The daemon side is the real `defaultSocketPath`, so
 * the two cannot drift apart. HOME and XDG_RUNTIME_DIR are made-up folders.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDoorHandlers } from "../guest-room/protocol.ts";
import * as concierge from "../lib/concierge.ts";
import * as keeper from "../lib/keeper.ts";
import { defaultSocketPath } from "../lib/runtime.ts";
import * as scout from "../lib/scout.ts";
import * as spawn from "../lib/spawn.ts";

const CLIENTS: [daemon: string, sockVar: string, status: () => Promise<{ version: string }>][] = [
  ["keeperd", "KEEPERD_SOCK", keeper.status],
  ["scoutd", "SCOUTD_SOCK", scout.status],
  ["concierged", "CONCIERGE_SOCK", concierge.status],
  ["launcherd", "LAUNCHERD_SOCK", spawn.status],
];

const VARS = ["HOME", "XDG_RUNTIME_DIR", "KEEPERD_HOST", "SCOUTD_HOST", ...CLIENTS.map(([, v]) => v)];
let saved: (string | undefined)[] = [];
let home = "";
let servers: { stop: () => void }[] = [];

beforeEach(() => {
  saved = VARS.map((v) => process.env[v]);
  for (const v of VARS) delete process.env[v];
  home = mkdtempSync(join(tmpdir(), "door-"));
  process.env.HOME = home;
});

afterEach(() => {
  for (const s of servers) s.stop();
  servers = [];
  VARS.forEach((v, i) => {
    if (saved[i] === undefined) delete process.env[v];
    else process.env[v] = saved[i];
  });
  rmSync(home, { recursive: true, force: true });
});

/** A stand-in daemon on `path` whose status answers with `label`. */
function listen(path: string, label: string): void {
  servers.push(Bun.listen({
    unix: path,
    socket: createDoorHandlers("door", { status: () => ({ version: label }) }, () => {}),
  }));
}

describe.each(CLIENTS)("the client of %s", (daemon, sockVar, status) => {
  test("finds a daemon started with its defaults", async () => {
    listen(defaultSocketPath(daemon), "default");
    expect((await status()).version).toBe("default");
  });

  test("finds a daemon started with its defaults under XDG_RUNTIME_DIR", async () => {
    process.env.XDG_RUNTIME_DIR = join(home, "xdg");
    mkdirSync(process.env.XDG_RUNTIME_DIR);
    listen(defaultSocketPath(daemon), "xdg");
    expect((await status()).version).toBe("xdg");
  });

  test("still finds a daemon directly in ~/.claude-box, also when `run` holds a socket", async () => {
    listen(defaultSocketPath(daemon), "default");
    listen(join(home, ".claude-box", `${daemon}.sock`), "older");
    expect((await status()).version).toBe("older");
  });

  test("still goes where its variable points, whatever else is there", async () => {
    listen(defaultSocketPath(daemon), "default");
    process.env[sockVar] = join(home, "named.sock");
    listen(process.env[sockVar]!, "named");
    expect((await status()).version).toBe("named");
  });

  test("needs no HOME when its variable names the socket", async () => {
    delete process.env.HOME;
    process.env[sockVar] = join(home, "named.sock");
    listen(process.env[sockVar]!, "named");
    expect((await status()).version).toBe("named");
  });
});
