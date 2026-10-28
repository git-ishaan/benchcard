// GitHub Action steps for benchcard. Uses only Node built-ins and the GitHub REST API.
//   node run.mjs render   → runs the CLI, writes step outputs and the job summary
//   node run.mjs comment  → optionally publishes the PNG, then creates or updates one PR comment
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const MARKER = "<!-- benchcard -->";
const BIN = fileURLToPath(new URL("../dist/src/bin.js", import.meta.url));
const env = (name) => (process.env[`INPUT_${name}`] ?? "").trim();
const outDir = env("OUTPUT_DIR") || "benchcard-output";
const files = { png: join(outDir, "benchcard.png"), markdown: join(outDir, "benchcard.md"), json: join(outDir, "benchcard.json") };

function render() {
  const args = [...env("RESULTS").split(/\s+/).filter(Boolean), "-o", files.png, "--markdown", "--json"];
  if (args[0] === "-o") fail("The `results` input is empty. Point it at your benchmark results file.");
  const flag = (name, input) => env(input) && args.push(`--${name}`, env(input));
  flag("labels", "LABELS");
  flag("baseline", "BASELINE");
  flag("group", "GROUP");
  flag("title", "TITLE");
  flag("style", "STYLE");
  flag("size", "SIZE");
  flag("theme", "THEME");
  flag("accent", "ACCENT");
  flag("machine", "MACHINE");

  let stdout;
  try {
    stdout = execFileSync(process.execPath, [BIN, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  } catch (err) {
    fail(`benchcard exited with code ${err.status}. See the message above.`);
  }
  appendFileSync(files.json, stdout);
  const summary = JSON.parse(stdout);
  output("headline", summary.headline.sentence);
  output("clear", String(summary.headline.clear));
  output("ratio", String(summary.headline.ratio));
  output("png", files.png);
  output("markdown", files.markdown);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${tableOnly()}\n`);
  console.log(summary.headline.sentence);
}

async function comment() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const pr = event.pull_request?.number;
  if (!pr) return console.log("Not a pull request event; skipping the comment.");
  const [owner, repo] = process.env.GITHUB_REPOSITORY.split("/");
  const api = github(owner, repo);

  let image = "";
  if (env("PUBLISH_IMAGE") === "true") {
    const url = await publishImage(api, env("IMAGE_BRANCH") || "benchcard-cards", `pr-${pr}/${process.env.GITHUB_SHA}.png`, owner, repo);
    image = `![benchmark card](${url})\n\n`;
  }
  const run = `${process.env.GITHUB_SERVER_URL}/${owner}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`;
  const body = `${MARKER}\n${image}${tableOnly()}\n\n<sub>Card files: [workflow run artifacts](${run})</sub>\n`;

  const comments = await api(`/issues/${pr}/comments?per_page=100`);
  const mine = comments.find((c) => c.body?.includes(MARKER));
  if (mine) await api(`/issues/comments/${mine.id}`, { method: "PATCH", body: { body } });
  else await api(`/issues/${pr}/comments`, { method: "POST", body: { body } });
  console.log(`${mine ? "Updated" : "Posted"} the benchcard comment on #${pr}.`);
}

/** Commits the PNG to an orphan branch (created on first use) and returns a URL that renders in comments. */
async function publishImage(api, branch, path, owner, repo) {
  const ref = await api(`/git/ref/heads/${branch}`, { allow404: true });
  if (!ref) {
    const tree = await api("/git/trees", {
      method: "POST",
      body: { tree: [{ path: "README.md", mode: "100644", type: "blob", content: "Benchmark cards published by the benchcard action.\n" }] },
    });
    const commit = await api("/git/commits", { method: "POST", body: { message: "Create benchcard image branch", tree: tree.sha, parents: [] } });
    await api("/git/refs", { method: "POST", body: { ref: `refs/heads/${branch}`, sha: commit.sha } });
  }
  const existing = await api(`/contents/${path}?ref=${branch}`, { allow404: true });
  await api(`/contents/${path}`, {
    method: "PUT",
    body: {
      message: `Benchmark card for ${path}`,
      content: readFileSync(files.png).toString("base64"),
      branch,
      ...(existing?.sha ? { sha: existing.sha } : {}),
    },
  });
  return `${process.env.GITHUB_SERVER_URL}/${owner}/${repo}/blob/${branch}/${path}?raw=true`;
}

function github(owner, repo) {
  const base = `${process.env.GITHUB_API_URL ?? "https://api.github.com"}/repos/${owner}/${repo}`;
  return async (path, { method = "GET", body, allow404 = false } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (allow404 && res.status === 404) return undefined;
    if (!res.ok) {
      const hint = res.status === 403 ? " Check the workflow `permissions:` (pull-requests: write, and contents: write for publish-image)." : "";
      fail(`GitHub API ${method} ${path} failed: ${res.status} ${await res.text()}${hint}`);
    }
    return res.status === 204 ? undefined : res.json();
  };
}

/** The Markdown file without its image line (the image is either published or only in the artifact). */
const tableOnly = () => readFileSync(files.markdown, "utf8").replace(/^!\[.*\]\(.*\)\n\n/m, "").trim();

function output(name, value) {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}<<__benchcard__\n${value}\n__benchcard__\n`);
}

function fail(message) {
  console.error(`::error title=benchcard::${message}`);
  process.exit(1);
}

const mode = process.argv[2];
if (mode === "render") render();
else if (mode === "comment") await comment();
else fail(`Unknown mode "${mode}". Use "render" or "comment".`);
