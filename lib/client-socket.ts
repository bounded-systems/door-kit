/**
 * client-socket.ts — where a client looks for its daemon when no `*_SOCK` or
 * `*_HOST` variable names it. One rule for every client in lib/.
 */

import { statSync } from "node:fs";
import { claudeBoxRunDir, type Env } from "./runtime.ts";

function isSocket(path: string): boolean {
  try {
    return statSync(path).isSocket();
  } catch {
    return false;
  }
}

/**
 * The socket of daemon `name`: `mounted` (the client's in-box path, if it has
 * one) when a socket is there, else `$XDG_RUNTIME_DIR`, else a socket directly in
 * `~/.claude-box`, else the daemon's own default, `~/.claude-box/run` (see
 * `defaultSocketPath` in runtime.ts). Looking creates no folder.
 */
export function clientSocketPath(name: string, env: Env = process.env, mounted?: string): string {
  if (mounted && isSocket(mounted)) return mounted;
  const runtime = env.XDG_RUNTIME_DIR;
  if (runtime) return `${runtime}/${name}.sock`;
  const run = claudeBoxRunDir(env); // throws without HOME
  const direct = `${env.HOME}/.claude-box/${name}.sock`;
  return isSocket(direct) ? direct : `${run}/${name}.sock`;
}
