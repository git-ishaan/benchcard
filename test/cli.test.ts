import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { fixture, pngSize } from "./helpers.js";

const BIN = fileURLToPath(new URL("../src/bin.js", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "benchcard-test-"));
after(() => rmSync(dir, { recursive: true, force: true }));

async function run(...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  try {
    const { stdout, stderr } = await promisify(execFile)(process.execPath, [BIN, ...args], { env: { ...process.env, NO_COLOR: "1" } });
    return { code: 0, stdout, stderr };
  } catch (err) {
    const e = err as { code: number; stdout: string; stderr: string };
    return { code: e.code, stdout: e.stdout, stderr: e.stderr };
  }
}

describe("benchcard CLI", () => {
  it("writes PNG and SVG with zero config", async () => {
    const out = join(dir, "zero.png");
    const r = await run(fixture("hyperfine-two.json"), "-o", out);
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /Headline\s+40× faster/);
    assert.deepEqual(pngSize(readFileSync(out)), { width: 1200, height: 630 });
    assert.ok(existsSync(join(dir, "zero.svg")));
  });

  it("--markdown and --json", async () => {
    const out = join(dir, "both.png");
    const r = await run(fixture("pytest-benchmark.json"), "-o", out, "--markdown", "--json");
    assert.equal(r.code, 0, r.stderr);
    const json = JSON.parse(r.stdout);
    assert.equal(json.tool, "pytest-benchmark");
    assert.equal(json.headline.clear, true);
    assert.equal(json.results.length, 2);
    assert.equal(json.machine.source, "input");
    assert.match(readFileSync(join(dir, "both.md"), "utf8"), /\| test_json \(baseline\) \|/);
  });

  it("--plain prints ASCII only", async () => {
    const r = await run(fixture("hyperfine-same.json"), "-o", join(dir, "plain.png"), "--plain");
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stdout, /No clear difference/);
    assert.doesNotMatch(r.stdout, /[^\x00-\x7f]/);
  });

  it("--quiet prints nothing on success", async () => {
    const r = await run(fixture("go-bench.txt"), "-o", join(dir, "quiet.png"), "-q");
    assert.equal(r.code, 0);
    assert.equal(r.stdout, "");
  });

  it("exits 2 with a helpful message on bad input or flags", async () => {
    for (const args of [[], ["missing.json"], [fixture("hyperfine-one-run.json")], [fixture("hyperfine-two.json"), "--size", "huge"], ["--nope"]]) {
      const r = await run(...args, "-o", join(dir, "bad.png"));
      assert.equal(r.code, 2, `args ${args.join(" ")}`);
      assert.match(r.stderr, /^benchcard: /);
    }
  });

  it("writes every embed format and injects into a Markdown file", async () => {
    const readme = join(dir, "README.md");
    writeFileSync(readme, "# Demo\n\n<!-- benchcard:start -->\n<!-- benchcard:end -->\n");
    const out = join(dir, "cards", "all.png");
    const r = await run(fixture("hyperfine-two.json"), "-o", out, "--style", "compare", "--badge", "--text", "--html", "--inject", readme);
    assert.equal(r.code, 0, r.stderr);
    for (const ext of [".png", ".svg", ".badge.svg", ".badge.json", ".txt", ".html"]) {
      assert.ok(existsSync(join(dir, "cards", `all${ext}`)), `missing all${ext}`);
    }
    assert.match(r.stdout, /updated .*README\.md/);
    assert.match(r.stdout, /┌─ new vs old/);
    assert.match(readFileSync(readme, "utf8"), /!\[new is 40× faster than old\]\(cards\/all\.png\)/);
    const again = await run(fixture("hyperfine-two.json"), "-o", out, "--style", "compare", "--inject", readme);
    assert.match(again.stdout, /unchanged .*README\.md/);
  });

  it("rejects --inject-id without --inject and unknown styles", async () => {
    assert.equal((await run(fixture("hyperfine-two.json"), "--inject-id", "x", "-o", join(dir, "x.png"))).code, 2);
    const r = await run(fixture("hyperfine-two.json"), "--style", "neon", "-o", join(dir, "x.png"));
    assert.equal(r.code, 2);
    assert.match(r.stderr, /Unknown --style "neon"/);
  });

  it("--help and --version", async () => {
    assert.match((await run("--help")).stdout, /Usage\n {2}benchcard <results\.\.\.>/);
    const pkg = JSON.parse(readFileSync(fileURLToPath(new URL("../../package.json", import.meta.url)), "utf8"));
    assert.equal((await run("--version")).stdout.trim(), pkg.version);
  });
});
