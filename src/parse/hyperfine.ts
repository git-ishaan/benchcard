import { UserError, type Dataset, type Variant } from "../model.js";
import { isNumber, isObject, num, variantFromSamples } from "./shared.js";

/** hyperfine `--export-json`: { results: [{ command, mean, stddev, times: [s, ...] }] } */
export function isHyperfine(json: unknown): boolean {
  return isObject(json) && Array.isArray(json.results) && json.results.some((r) => isObject(r) && "command" in r && "mean" in r);
}

export function parseHyperfine(json: unknown): Dataset {
  if (!isObject(json) || !Array.isArray(json.results)) throw new UserError("Not a hyperfine JSON export.");
  const variants: Variant[] = json.results.map((r, i) => {
    if (!isObject(r)) throw new UserError(`hyperfine result #${i + 1} is not an object.`);
    const name = typeof r.command === "string" ? r.command : `command ${i + 1}`;
    const times = Array.isArray(r.times) ? r.times.filter(isNumber) : [];
    if (times.length > 0) return variantFromSamples(name, times);
    return {
      name,
      mean: num(r.mean, `${name}.mean`),
      stddev: isNumber(r.stddev) ? r.stddev : 0,
      runs: 1,
    };
  });
  return { tool: "hyperfine", variants };
}
