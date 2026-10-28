import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import os from "node:os";
import type { MachineInfo } from "./model.js";

/** Hardware and OS of the computer benchcard is running on. Every probe is best effort. */
export function detectMachine(): MachineInfo {
  const m: MachineInfo = {};
  const cpu = os.cpus()[0]?.model.replace(/\s+/g, " ").trim();
  if (cpu) m.cpu = cpu;
  m.cores = typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
  m.memoryGB = Math.round(os.totalmem() / 2 ** 30);
  m.os = osName();
  return m;
}

function osName(): string {
  try {
    if (process.platform === "darwin") {
      return `macOS ${execFileSync("sw_vers", ["-productVersion"], { encoding: "utf8", timeout: 2000 }).trim()}`;
    }
    if (process.platform === "linux") {
      const pretty = /^PRETTY_NAME="?([^"\n]+)"?/m.exec(readFileSync("/etc/os-release", "utf8"));
      if (pretty?.[1]) return pretty[1];
    }
    if (process.platform === "win32") return os.version();
  } catch {
    // Fall through to the generic name.
  }
  return `${os.type()} ${os.release()}`;
}

export function formatMachine(m: MachineInfo): string {
  const parts: string[] = [];
  if (m.cpu) parts.push(m.cpu);
  if (m.cores) parts.push(`${m.cores} cores`);
  if (m.memoryGB) parts.push(`${m.memoryGB} GB`);
  if (m.os) parts.push(m.os);
  if (m.runtime) parts.push(m.runtime);
  return parts.join(" · ");
}

export type MachineSource = "flag" | "input" | "detected";

/**
 * Hardware recorded in the input wins. When the input records no CPU, benchcard assumes the
 * benchmark ran on this computer and fills hardware from it (keeping any runtime the input recorded).
 */
export function resolveMachine(
  fromInput: MachineInfo | undefined,
  override: string | undefined,
  detect: () => MachineInfo = detectMachine,
): { text: string; source: MachineSource } {
  if (override !== undefined) return { text: override.trim(), source: "flag" };
  if (fromInput?.cpu) return { text: formatMachine(fromInput), source: "input" };
  return { text: formatMachine({ ...detect(), ...fromInput }), source: "detected" };
}
