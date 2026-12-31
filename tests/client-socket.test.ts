/** The order in which a client looks for its daemon, with a made-up `/run`. */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clientSocketPath } from "../lib/client-socket.ts";

let dir = "";
let servers: { stop: () => void }[] = [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "door-"));
});

afterEach(() => {
  for (const s of servers) s.stop();
  servers = [];
  rmSync(dir, { recursive: true, force: true });
});

test("a socket at the in-box path comes first", () => {
  const mounted = join(dir, "mounted.sock");
  servers.push(Bun.listen({ unix: mounted, socket: { data() {} } }));
  expect(clientSocketPath("keeperd", { HOME: dir, XDG_RUNTIME_DIR: "/xdg" }, mounted)).toBe(mounted);
});

test("an in-box path that is missing, or is no socket, is passed over", () => {
  const mounted = join(dir, "mounted.sock");
  expect(clientSocketPath("keeperd", { XDG_RUNTIME_DIR: "/xdg" }, mounted)).toBe("/xdg/keeperd.sock");
  writeFileSync(mounted, "");
  expect(clientSocketPath("keeperd", { XDG_RUNTIME_DIR: "/xdg" }, mounted)).toBe("/xdg/keeperd.sock");
});

test("with nothing listening it names the daemon's default, and creates no folder", () => {
  expect(clientSocketPath("keeperd", { HOME: dir })).toBe(join(dir, ".claude-box/run/keeperd.sock"));
  expect(existsSync(join(dir, ".claude-box"))).toBe(false);
});

test("a socket directly in ~/.claude-box comes before `run`", () => {
  mkdirSync(join(dir, ".claude-box"));
  const direct = join(dir, ".claude-box/keeperd.sock");
  servers.push(Bun.listen({ unix: direct, socket: { data() {} } }));
  expect(clientSocketPath("keeperd", { HOME: dir })).toBe(direct);
});

test("with neither HOME nor XDG_RUNTIME_DIR it says so, and names no path", () => {
  const missing = join(dir, "mounted.sock");
  for (const env of [{}, { HOME: "" }]) {
    expect(() => clientSocketPath("keeperd", env)).toThrow("set HOME or XDG_RUNTIME_DIR");
    expect(() => clientSocketPath("keeperd", env, missing)).toThrow("set HOME or XDG_RUNTIME_DIR");
  }
});

test("a socket at the in-box path needs no HOME", () => {
  const mounted = join(dir, "mounted.sock");
  servers.push(Bun.listen({ unix: mounted, socket: { data() {} } }));
  expect(clientSocketPath("keeperd", {}, mounted)).toBe(mounted);
});
