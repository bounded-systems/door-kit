/** Where a daemon listens by default, and what its help says about it. */
import { expect, spyOn, test } from "bun:test";
import { defaultSocketPath, parseArgs, showUsage } from "../lib/runtime.ts";

test("with neither HOME nor XDG_RUNTIME_DIR a daemon has no default socket", () => {
  for (const env of [{}, { HOME: "" }]) {
    expect(() => defaultSocketPath("keeperd", env)).toThrow("set HOME or XDG_RUNTIME_DIR");
  }
});

test("XDG_RUNTIME_DIR, or the daemon's own variable, needs no HOME", () => {
  expect(defaultSocketPath("keeperd", { XDG_RUNTIME_DIR: "/xdg" })).toBe("/xdg/keeperd.sock");
  expect(parseArgs("keeperd", ["serve"], { KEEPERD_SOCK: "/named.sock" }).socket).toBe("/named.sock");
});

test("a daemon given a socket path needs neither HOME nor XDG_RUNTIME_DIR", () => {
  for (const flag of ["--socket", "-s", "--unix"]) {
    expect(parseArgs("keeperd", ["serve", flag, "/given.sock"], {})).toEqual({
      command: "serve",
      socket: "/given.sock",
      port: undefined,
    });
  }
});

test("a daemon given no socket path takes the default, or says what is missing", () => {
  expect(parseArgs("keeperd", ["serve"], { XDG_RUNTIME_DIR: "/xdg" }).socket).toBe("/xdg/keeperd.sock");
  expect(() => parseArgs("keeperd", ["serve"], {})).toThrow("set HOME or XDG_RUNTIME_DIR");
});

test("the help names the folder in the user's home", () => {
  const log = spyOn(console, "log").mockImplementation(() => {});
  try {
    showUsage("keeperd", "a daemon");
    expect(String(log.mock.calls[0]?.[0])).toContain("(fallback: ~/.claude-box/run/keeperd.sock)");
  } finally {
    log.mockRestore();
  }
});
