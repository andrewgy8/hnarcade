#!/usr/bin/env node

/**
 * Lists newsletter candidates: games added since the last issue, ranked by
 * live HN points, with the top HN comments for each and stats for the
 * "By the Numbers" section.
 *
 * Usage:
 *   node scripts/newsletter-candidates.mjs                    # since lastDate in featured-games.json
 *   node scripts/newsletter-candidates.mjs --since=2026-11-01 # custom start date (inclusive)
 *   node scripts/newsletter-candidates.mjs --until=2026-11-30 # custom end date (inclusive)
 *   node scripts/newsletter-candidates.mjs --top=10           # how many games get comment lookups
 *   node scripts/newsletter-candidates.mjs --json             # machine-readable output
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const ROOT = join(import.meta.dirname, "..");
const GAMES_DIR = join(ROOT, "docs", "games");
const META_FILE = join(ROOT, "newsletters", "featured-games.json");

const { values: flags } = parseArgs({
  options: {
    since: { type: "string" },
    until: { type: "string" },
    top: { type: "string", default: "8" },
    json: { type: "boolean", default: false },
  },
  strict: false,
});

const meta = JSON.parse(readFileSync(META_FILE, "utf8"));
const featured = new Set(meta.featuredGames ?? []);
const since = flags.since ?? meta.lastDate ?? "1970-01-01";
const until = flags.until ?? "9999-12-31";
const TOP_N = parseInt(flags.top, 10);

// ---------------------------------------------------------------------------
// Game files
// ---------------------------------------------------------------------------

function field(frontmatter, name) {
  const m = frontmatter.match(new RegExp(`^${name}:\\s*(.*)$`, "m"));
  return m ? m[1].trim().replace(/^["']|["']$/g, "") : null;
}

function tableLink(body, label) {
  const m = body.match(new RegExp(`\\*\\*${label}\\*\\*\\s*\\|\\s*\\[[^\\]]*\\]\\(([^)]+)\\)`));
  return m ? m[1] : null;
}

function readGame(file) {
  const content = readFileSync(join(GAMES_DIR, file), "utf8");
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return null;
  const [, fm, body] = match;
  const tags = (field(fm, "tags") ?? "")
    .replace(/[[\]]/g, "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const screenshot = field(fm, "screenshot");
  return {
    slug: file.replace(/\.md$/, ""),
    title: field(fm, "title"),
    description: field(fm, "description"),
    dateAdded: field(fm, "dateAdded"),
    hnId: field(fm, "hnId"),
    points: parseInt(field(fm, "points") ?? "0", 10) || 0,
    tags,
    image: screenshot && !screenshot.startsWith("http") ? `https://hnarcade.com${screenshot}` : screenshot,
    playUrl: tableLink(body, "Play"),
    sourceUrl: tableLink(body, "Source"),
    pageUrl: `https://hnarcade.com/games/${file.replace(/\.md$/, "")}`,
  };
}

// ---------------------------------------------------------------------------
// HN API (official Firebase API: `kids` is in ranked order, unlike Algolia)
// ---------------------------------------------------------------------------

async function hnItem(id) {
  const resp = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
  if (!resp.ok) throw new Error(`HN item ${id}: ${resp.status}`);
  return resp.json();
}

function stripHtml(html) {
  return html
    .replace(/<p>/g, "\n\n")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>.*?<\/a>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&#x2F;/g, "/")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&")
    .trim();
}

async function enrich(game) {
  if (!game.hnId) return { ...game, comments: [] };
  try {
    const story = await hnItem(game.hnId);
    const kids = (story.kids ?? []).slice(0, 5);
    const comments = (await Promise.all(kids.map(hnItem)))
      .filter((c) => c && !c.deleted && !c.dead && c.text && c.by !== story.by)
      .slice(0, 3)
      .map((c) => ({
        by: c.by,
        url: `https://news.ycombinator.com/item?id=${c.id}`,
        text: stripHtml(c.text),
      }));
    return {
      ...game,
      points: story.score ?? game.points,
      commentCount: story.descendants ?? 0,
      hnUrl: `https://news.ycombinator.com/item?id=${game.hnId}`,
      comments,
    };
  } catch (err) {
    return { ...game, comments: [], error: err.message };
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const all = readdirSync(GAMES_DIR)
  .filter((f) => f.endsWith(".md"))
  .map(readGame)
  .filter(Boolean);

const inWindow = all.filter(
  (g) => g.dateAdded && g.dateAdded > since && g.dateAdded <= until,
);
const unfeatured = inWindow.filter((g) => !featured.has(g.slug));

// Refresh points for every candidate (stored points stop updating 14 days
// after a game is added), then fetch comments only for the top N.
const withPoints = await Promise.all(
  unfeatured.map(async (g) => {
    if (!g.hnId) return g;
    try {
      const story = await hnItem(g.hnId);
      return { ...g, points: story.score ?? g.points };
    } catch {
      return g;
    }
  }),
);
withPoints.sort((a, b) => b.points - a.points);
const top = await Promise.all(withPoints.slice(0, TOP_N).map(enrich));
const rest = withPoints.slice(TOP_N);

const tagCounts = {};
const ignoreTags = new Set(["browser", "free", "desktop", "mobile", "paid", "open-source"]);
for (const g of inWindow) {
  for (const t of g.tags) if (!ignoreTags.has(t)) tagCounts[t] = (tagCounts[t] ?? 0) + 1;
}
const topTags = Object.entries(tagCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);

const stats = {
  window: { since, until },
  gamesAdded: inWindow.length,
  totalGames: all.length,
  topTags,
  openSource: inWindow.filter((g) => g.tags.includes("open-source")).length,
  multiplayer: inWindow.filter((g) => g.tags.includes("multiplayer")).length,
};

if (flags.json) {
  console.log(JSON.stringify({ stats, candidates: top, others: rest }, null, 2));
  process.exit(0);
}

console.log(`\nNewsletter candidates: added after ${since}${until !== "9999-12-31" ? ` up to ${until}` : ""}`);
console.log(`Games added: ${stats.gamesAdded} (${unfeatured.length} not yet featured). Total in directory: ${stats.totalGames}`);
console.log(`Top tags: ${topTags.map(([t, n]) => `${t} (${n})`).join(", ")}`);
console.log(`Open source: ${stats.openSource}. Multiplayer: ${stats.multiplayer}\n`);

for (const [i, g] of top.entries()) {
  console.log(`${i + 1}. ${g.title}  [${g.slug}]`);
  console.log(`   ${g.points} points, ${g.commentCount ?? "?"} comments, added ${g.dateAdded}, tags: ${g.tags.join(", ")}`);
  console.log(`   ${g.description ?? ""}`);
  console.log(`   play: ${g.playUrl ?? g.sourceUrl ?? "none"}  hn: ${g.hnUrl ?? "none"}`);
  for (const c of g.comments) {
    const text = c.text.replace(/\s+/g, " ");
    console.log(`   > ${text.length > 240 ? text.slice(0, 240) + "..." : text} (${c.by})`);
  }
  if (g.error) console.log(`   ! ${g.error}`);
  console.log();
}

if (rest.length) {
  console.log("Others (by points):");
  for (const g of rest) console.log(`   ${g.points}\t${g.title}  [${g.slug}]`);
}
