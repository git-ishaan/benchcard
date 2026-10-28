/** One benchmarked thing. All times are seconds per iteration. */
export interface Variant {
  name: string;
  mean: number;
  stddev: number;
  /** Number of measurements (runs, rounds or samples) behind `mean`. */
  runs: number;
  /** Raw per-measurement times in seconds, when the tool exported them. */
  samples?: number[];
}

export interface MachineInfo {
  cpu?: string;
  cores?: number;
  memoryGB?: number;
  os?: string;
  runtime?: string;
}

/** What a parser returns: one comparison set taken from one input. */
export interface Dataset {
  /** Display name of the tool that produced the input, e.g. "hyperfine". */
  tool: string;
  variants: Variant[];
  /** Machine details recorded by the tool itself, if it records any. */
  machine?: MachineInfo;
  /** Name of the group the variants came from, when the input has groups. */
  group?: string;
  /** Every group in the input, so the CLI can tell the user what else exists. */
  groups?: string[];
}

/** A problem with the user's input or flags. The CLI prints the message and exits with code 2. */
export class UserError extends Error {
  override name = "UserError";
}
