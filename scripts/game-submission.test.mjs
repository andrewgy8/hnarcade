import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  extractPageEvidence, suggestGameReview, reviewCandidate, formatGameReview,
  fetchPageEvidence, existingIssueIndex, issueAlreadyExists,
} from "./game-submission.mjs";

const suggest = (title, url, html = "") =>
  suggestGameReview({ title, url, pageEvidence: extractPageEvidence(html) });

test("uses actual landing-page casing, not the Show HN description", () => {
  const result = suggest("Show HN: Bigboard.games – Turn phones into one game board",
    "https://bigboard.games/", '<meta content="BIGBOARD.GAMES" property="og:title">');
  assert.equal(result.gameName, "BIGBOARD.GAMES");
  assert.deepEqual(result.flags, []);
  assert.match(formatGameReview(result), /og:title: BIGBOARD.GAMES/);
});

test("uses page and URL evidence for a prose headline", () => {
  const result = suggest('Show HN: I made a daily game where you guess the artist',
    "https://easle.net/", '<title>Easle</title><meta name="description" content="Daily game">');
  assert.equal(result.gameName, "Easle");
  assert.deepEqual(result.flags, []);
});

test("retains punctuation, entities and multi-word proper names", () => {
  const result = suggest("Show HN: Rock-n-Roll & Riddle – a puzzle game",
    "https://example.com/rock-n-roll-riddle",
    '<title>Rock-n-Roll &amp; Riddle</title>');
  assert.equal(result.gameName, "Rock-n-Roll & Riddle");
  assert.deepEqual(result.flags, []);
});

test("recognizes an explicit quoted name in a prose title", () => {
  const result = suggest('Show HN: I built a puzzle game called "A Dark Room"',
    "https://example.com/game", '<title>A Dark Room</title>');
  assert.equal(result.gameName, "A Dark Room");
  assert.deepEqual(result.flags, []);
});

test("conflicting evidence is visible and is not treated as certain", () => {
  const result = suggest("Show HN: Pocket Models – an open world game", "https://example.com/",
    '<meta property="og:title" content="Creature Quest"><title>Pocket Models</title>');
  assert.equal(result.gameName, "Pocket Models");
  assert.deepEqual(result.flags, ["ambiguous-name"]);
  assert.match(formatGameReview(result), /Creature Quest/);
});

test("falls back to heading and flags absent/unavailable metadata", async () => {
  const result = await reviewCandidate({
    title: "Show HN: Smartest Chess Country – Fast no-login chess ranked by country",
    url: "https://smartestchesscountry.vercel.app/",
  }, async () => { throw new Error("timeout"); });
  assert.equal(result.gameName, "Smartest Chess Country");
  assert.deepEqual(result.flags, ["ambiguous-name"]);
  assert.match(formatGameReview(result), /metadata unavailable/);
});

test("a descriptive title without a plausible name requires a correction", () => {
  const result = suggest("Show HN: I made a game where you can fly", "https://example.com/");
  assert.equal(result.gameName, "Name needs review");
  assert.ok(result.flags.includes("ambiguous-name"));
});

test("game development tools and directories are flagged, not automatically rejected", () => {
  const result = suggest("Show HN: Forge – A game engine", "https://forge.example/",
    '<title>Forge</title><meta name="description" content="Game engine for indie developers">');
  assert.equal(result.gameName, "Forge");
  assert.deepEqual(result.flags, ["possible-non-game"]);
  assert.match(formatGameReview(result), /apply the `reviewed` label/);
  assert.ok(suggest("Show HN: My game directory", "https://example.com/").flags.includes("possible-non-game"));
});

test("does not take metadata from HTML comments/scripts or repeat arbitrary meta tags", () => {
  const evidence = extractPageEvidence('<!-- <title>Fake</title> --><script>var x = "<title>Fake</title>";</script><title>Real</title><meta property="og:title" content="Real"><meta property="og:title" content="Fake">');
  assert.deepEqual(evidence, [{source: "og:title", value: "Real"}, {source: "HTML title", value: "Real"}]);
});

test("review text cannot inject a new issue form field", () => {
  const result = suggest("Show HN: Maze – A puzzle game", "https://example.com",
    '<title>Maze</title><meta name="description" content="foo&#10;### Game Name &lt;tag&gt;">');
  const review = formatGameReview(result);
  assert.equal(review.split("\n").filter(l => l.startsWith("### ")).length, 1);
  assert.ok(!review.includes("<tag>"));
});

test("unsafe or unsupported metadata URLs fail without making a request", async () => {
  for (const url of ["file:///etc/passwd", "http://127.0.0.1", "http://[::1]", "http://169.254.169.254/", "https://user:pass@example.com/", "https://example.com:444/"]) {
    assert.deepEqual(await fetchPageEvidence(url), []);
  }
});

test("renamed and rejected submissions still deduplicate by HN ID", () => {
  const existing = existingIssueIndex([
    { title: "[Game]: Approved Name", body: "### Hacker News Thread\n\nhttps://news.ycombinator.com/item?id=123" },
    { title: "[Game]: Rejected", body: "**HN Thread:** https://news.ycombinator.com/item?id=456" },
    { title: "[Game]: Old Name", body: "" },
  ]);
  assert.ok(issueAlreadyExists({ id: "123", gameName: "Wrong guess" }, existing));
  assert.ok(issueAlreadyExists({ id: 456, gameName: "Another guess" }, existing));
  assert.ok(issueAlreadyExists({ id: "789", gameName: "Old Name" }, existing));
  assert.ok(!issueAlreadyExists({ id: "789", gameName: "Approved Name" }, existing));
});

// Execute the actual github-script block with mocked GitHub, filesystem and HN.
// No GitHub credentials, package install, network or writes are needed.
const workflow = readFileSync(new URL("../.github/workflows/create-game-pr.yml", import.meta.url), "utf8");
const generate = workflow.split("      - name: Generate game file")[1].split("      - name: Install Playwright")[0]
  .split("          script: |\n")[1].split("        env:")[0].split("\n").map(l => l.slice(12)).join("\n");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const run = new AsyncFunction("require", "process", "context", "github", "core", "fetch", generate);
const require = createRequire(import.meta.url);

function workflowFixture(overrides = {}) {
  const data = {
    "game-name": "  Final Game: Remix  ",
    "play-url": "example.com",
    "hn-thread": "https://news.ycombinator.com/item?id=123",
    "author-name": "author",
    "tags": "browser, free",
    "description": "An actual puzzle game.",
    ...overrides.data,
  };
  const issue = {
    body: "reviewed form body",
    title: "[Game]: Old Headline",
    state: "open",
    labels: ["game-submission", "reviewed"].map(name => ({ name })),
    ...overrides.issue,
  };
  const outputs = {}, writes = [], updates = [];
  const execute = () => run(name => name === "fs" ? {
    writeFileSync(path, content, options) {
      if (overrides.existingFile) throw new Error("EEXIST");
      writes.push({ path, content, options });
    },
  } : require(name), { env: { ISSUE_JSON: JSON.stringify(data) } },
  { issue: { number: 42 }, repo: { owner: "owner", repo: "repo" }, payload: { issue: { ...issue, body: "reviewed form body" } } },
  { rest: { issues: {
    get: async () => ({ data: issue }),
    update: async fields => { updates.push(fields); },
  } } },
  { setOutput: (key, value) => { outputs[key] = value; } },
  async () => ({ ok: true, json: async () => ({ points: 10 }) }));
  return { execute, outputs, writes, updates };
}

test("approved form name synchronizes issue, generated page, slug and PR inputs", async () => {
  const { execute, outputs, writes, updates } = workflowFixture();
  await execute();
  assert.equal(outputs["game-name"], "Final Game: Remix");
  assert.equal(outputs.slug, "final-game-remix");
  assert.equal(updates[0].title, "[Game]: Final Game: Remix");
  assert.equal(writes[0].path, "docs/games/final-game-remix.md");
  assert.match(writes[0].content, /title: "Final Game: Remix"/);
  assert.match(writes[0].content, /# Final Game: Remix\n/);
  assert.match(writes[0].content, /Show HN: Final Game: Remix/);
  assert.equal(writes[0].options.flag, "wx");
  assert.ok(!writes[0].content.includes("Automated Review"));
  assert.ok(workflow.includes('title: "Add game: ${{ steps.generate.outputs.game-name }}"'));
  assert.ok(workflow.includes('branch: "add-game/issue-${{ github.event.issue.number }}"'));
  assert.ok(workflow.includes("github.event.label.name == 'reviewed'"));
  assert.ok(!workflow.includes("enable-pull-request-automerge"));
});

test("literal name punctuation is preserved in frontmatter and escaped in Markdown", async () => {
  const name = 'Puzzle "X" [Edition] \\ Remix';
  const { execute, outputs, writes, updates } = workflowFixture({ data: { "game-name": name } });
  await execute();
  assert.equal(outputs["game-name"], name);
  assert.equal(updates[0].title, "[Game]: " + name);
  assert.equal(writes[0].content.split("\n")[1], "title: " + JSON.stringify(name));
  assert.ok(writes[0].content.includes("# " + outputs["markdown-name"]));
  assert.ok(outputs["markdown-name"].includes("\\[Edition\\]"));
});

test("unreviewed, rejected, closed and changed submissions cannot generate PR inputs", async () => {
  for (const issue of [
    { labels: [{ name: "game-submission" }] },
    { labels: ["game-submission", "reviewed", "not-a-game"].map(name => ({ name })) },
    { state: "closed" },
    { body: "changed after approval" },
  ]) {
    const { execute, writes, updates, outputs } = workflowFixture({ issue });
    await assert.rejects(execute, /not approved/);
    assert.deepEqual(writes, []);
    assert.deepEqual(updates, []);
    assert.deepEqual(outputs, {});
  }
});

test("empty, placeholder, multiline, non-sluggable and colliding approved names stop generation", async () => {
  for (const name of [" ", "Name needs review", "Game\nInjected", "🧩"]) {
    const { execute, writes, updates } = workflowFixture({ data: { "game-name": name } });
    await assert.rejects(execute, /Game Name/);
    assert.deepEqual(writes, []);
    assert.deepEqual(updates, []);
  }
  const { execute, outputs, updates } = workflowFixture({ existingFile: true });
  await assert.rejects(execute, /EEXIST/);
  assert.deepEqual(outputs, {});
  assert.deepEqual(updates, []);
});

test("scraper, archive and manual HN intake draft the same reviewable issue", async t => {
  const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { spawnSync } = await import("node:child_process");
  const dir = mkdtempSync(join(tmpdir(), "hnarcade-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const log = join(dir, "gh.log");
  writeFileSync(join(dir, "gh"), '#!/usr/bin/env node\n' +
    'const args = process.argv.slice(2);\n' +
    'if (args[1] === "list") console.log("[]");\n' +
    'else { require("node:fs").appendFileSync(process.env.GH_LOG, JSON.stringify(args) + "\\n"); console.log("https://github.com/example/test/issues/1"); }\n',
    { mode: 0o755 });
  const hit = { title: "Show HN: Forge – A game engine", objectID: "123", id: 123, url: "https://127.0.0.1/", author: "author", points: 10 };
  // Stub HN requests. IP-literal landing page is skipped by fetchPageEvidence.
  const shim = "data:text/javascript," + encodeURIComponent(`globalThis.fetch = async () => ({ok: true, json: async () => ({hits: [${JSON.stringify(hit)}], nbPages: 1, ...${JSON.stringify(hit)}})});`);
  for (const args of [
    ["scripts/scrape-hn.mjs", "--create-issues"],
    ["scripts/scrape-hn.mjs", "--archive", "--month=2022-03", "--pick=1"],
    ["scripts/submit-from-hn.mjs", "123"],
  ]) {
    const result = spawnSync(process.execPath, ["--import", shim, ...args], {
      cwd: new URL("../", import.meta.url),
      env: { ...process.env, PATH: dir + ":" + process.env.PATH, GH_LOG: log },
      encoding: "utf8", timeout: 10000,
    });
    assert.equal(result.status, 0, result.stderr);
  }
  const issues = readFileSync(log, "utf8").trim().split("\n").map(JSON.parse);
  assert.equal(issues.length, 3);
  for (const args of issues) {
    assert.equal(args[args.indexOf("--title") + 1], "[Game]: Forge");
    assert.ok(!args[args.indexOf("--label") + 1].includes("reviewed"));
    const body = args[args.indexOf("--body") + 1];
    assert.match(body, /### Game Name\n\nForge/);
    assert.match(body, /### Automated Review\n\nReview flags: ambiguous-name, possible-non-game/);
    assert.match(body, /item\?id=123/);
  }
});
