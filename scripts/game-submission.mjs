// Suggestions are evidence for a maintainer, never an approval.
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { lookup } from "node:dns";
import { isIP } from "node:net";

const GAME_SIGNAL = /\b(games?|puzzles?|arcade|chess|rpg|platformer|roguelike|sudoku|tetris|wordle|minesweeper|sokoban|playable|play now)\b/i;
const TOOL_SIGNAL = /\b(game engines?|engines? for games?|game (?:development|design|creation|editor|toolkit|framework|library|analytics|launcher|server)|(?:framework|library|sdk|api|toolkit|editor|platform|tool) (?:for|to (?:build|make|create)) (?:\w+ ){0,4}games?|(?:game|gaming) (?:news|reviews?|directory|collection|aggregator)|tutorial|how to build)\b/i;

function clean(value = "") {
  return String(value ?? "").replace(/&#(x[0-9a-f]+|\d+);/gi, (_, n) => {
    const cp = n[0].toLowerCase() === "x" ? parseInt(n.slice(1), 16) : Number(n);
    return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : " ";
  }).replace(/&(amp|quot|apos|lt|gt|nbsp|ndash|mdash);/gi, (_, n) =>
    ({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", ndash: "–", mdash: "—" })[n.toLowerCase()]
  ).replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
}

function nameKey(name) {
  return name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function plausible(value) {
  return Boolean(value && nameKey(value) && value.length <= 80 &&
    value.split(/\s+/).length <= 10 && !/^(?:#|```|- \[)/.test(value) &&
    !/^(?:i |we |my |our |(?:a|an) (?:\w+ ){0,3}(?:game|puzzle) (?:about|where|that|for) |the best |play |how |what |why |can |try |welcome|home\b|index\b|loading|untitled|just a moment|access denied|sign in|404\b)/i.test(value) &&
    !/^(?:game|games|game site|puzzle|daily game|website|itch\.io|github|vercel|vite app|react app|steam)$/i.test(value));
}

function nameFromTitle(value) {
  const title = clean(value).replace(/^show hn:\s*/i, "");
  // Only strip a separated description, not a hyphen in a proper name.
  const quoted = title.match(/\b(?:called|named)\s+["“]([^"”]+)["”]/i)?.[1];
  if (plausible(quoted)) return quoted;
  const [first, ...rest] = title.split(/\s+[–—|-]\s+|:\s+/);
  if (rest.length && (GAME_SIGNAL.test(rest.join(" ")) || /\b(?:play|guess|build|solve|create|match|free|online|browser)\b/i.test(rest.join(" ")) || title.includes(" | ") || !plausible(title))) {
    return plausible(first) ? first : null;
  }
  return plausible(title) ? title : null;
}

export function extractPageEvidence(html) {
  html = html.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "");
  const evidence = [];
  for (const match of html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    const attrs = Object.fromEntries([...match[0].matchAll(/([^\s"'<>/=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
      .map(([, key, double, single, bare]) => [key.toLowerCase(), double ?? single ?? bare]));
    const type = (attrs.property || attrs.name || "").toLowerCase();
    if (["application-name", "og:title", "twitter:title", "description", "og:description"].includes(type) && attrs.content && !evidence.some(e => e.source === type)) {
      evidence.push({ source: type, value: clean(attrs.content).slice(0, 300) });
    }
  }
  const title = html.match(/<title\b[^>]*>([^<]*)<\/title\s*>/i);
  if (title) evidence.push({ source: "HTML title", value: clean(title[1]).slice(0, 300) });
  return evidence;
}

export function suggestGameReview({ title, url, pageEvidence = [] }) {
  const headline = clean(title).replace(/^show hn:\s*/i, "");
  const hnName = nameFromTitle(headline);
  const metadata = ["application-name", "og:title", "HTML title", "twitter:title"].flatMap(source =>
    pageEvidence.filter(e => e.source === source).map(e => ({ source, name: nameFromTitle(e.value) })).filter(e => e.name));
  const names = [...metadata, ...(hnName ? [{ source: "HN headline", name: hnName }] : [])];
  let urlKeys = [];
  try {
    const u = new URL(url);
    urlKeys = [u.hostname.replace(/^www\./, "").split(".")[0], ...u.pathname.split("/")].map(nameKey);
  } catch { /* missing/invalid URL is not corroboration */ }

  // Prefer page spelling when it agrees with the HN headline or URL.
  const corroborated = metadata.find(e => (hnName && nameKey(e.name) === nameKey(hnName)) || urlKeys.includes(nameKey(e.name)));
  const gameName = corroborated?.name || (hnName && urlKeys.includes(nameKey(hnName)) ? hnName : names[0]?.name) || "Name needs review";
  const selectedKey = nameKey(gameName);
  const agrees = Boolean(metadata.length && (hnName && nameKey(hnName) === selectedKey ||
    urlKeys.includes(selectedKey)));
  const conflicts = names.some(e => nameKey(e.name) !== selectedKey);
  const flags = [];
  if (!agrees || conflicts) flags.push("ambiguous-name");
  const text = [headline, ...pageEvidence.map(e => e.value)].join(" ");
  if (!url || TOOL_SIGNAL.test(text) || !GAME_SIGNAL.test(text)) flags.push("possible-non-game");
  return { gameName, flags, evidence: [{ source: "HN headline", value: headline }, ...pageEvidence] };
}

// Never send credentials, execute page scripts, follow redirects, or connect to
// private/loopback/link-local addresses. Pin DNS through the request's lookup.
function publicIPv4(address) {
  const [a, b, c] = address.split(".").map(Number);
  return isIP(address) === 4 && a > 0 && a < 224 && a !== 10 && a !== 127 &&
    !(a === 100 && b >= 64 && b <= 127) && !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) &&
    !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) &&
    !(a === 203 && b === 0 && c === 113);
}

export async function fetchPageEvidence(url) {
  try {
    const u = new URL(url);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password ||
        u.port || !u.hostname.includes(".") || isIP(u.hostname)) return [];
    const request = u.protocol === "https:" ? httpsRequest : httpRequest;
    const html = await new Promise((resolve, reject) => {
      const req = request(u, {
        family: 4,
        signal: AbortSignal.timeout(5000),
        headers: { Accept: "text/html" },
        lookup(host, options, callback) {
          lookup(host, { family: 4 }, (error, address) => {
            if (error || !publicIPv4(address)) return callback(error || new Error("Non-public address"));
            return options.all ? callback(null, [{ address, family: 4 }]) : callback(null, address, 4);
          });
        },
      }, res => {
        if (res.statusCode !== 200 || !/^text\/html\b/i.test(res.headers["content-type"] || "")) {
          res.destroy();
          return resolve("");
        }
        let bytes = 0;
        const chunks = [];
        res.on("data", chunk => {
          bytes += chunk.length;
          chunks.push(chunk.subarray(0, Math.max(0, 65536 - (bytes - chunk.length))));
          if (bytes >= 65536) { resolve(Buffer.concat(chunks).toString("utf8")); res.destroy(); }
        });
        res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
        res.on("error", reject);
      });
      req.on("error", reject);
      req.end();
    });
    return extractPageEvidence(html);
  } catch {
    return []; // unavailable metadata is a review flag, not a failed scrape
  }
}

export async function reviewCandidate(candidate, fetchEvidence = fetchPageEvidence) {
  let pageEvidence = [];
  try { pageEvidence = await fetchEvidence(candidate.url); } catch { /* review manually */ }
  return { ...candidate, ...suggestGameReview({ ...candidate, pageEvidence }) };
}

export function formatGameReview(candidate) {
  // Escape untrusted HTML/Markdown and keep each item on one line.
  const safe = s => clean(s).replace(/[&<>"'@`\\*_[\]{}]/g, c => `&#${c.codePointAt(0)};`);
  return [
    "### Automated Review",
    "",
    `Review flags: ${candidate.flags.join(", ") || "none"}`,
    "",
    ...candidate.evidence.map(e => `- ${e.source}: ${safe(e.value)}`),
    ...(candidate.evidence.length === 1 ? ["- Landing-page metadata unavailable."] : []),
    "",
    "Check that this is a playable game and edit **Game Name** above if needed, then apply the `reviewed` label. That name becomes the issue, PR and game page title.",
  ].join("\n");
}

export function existingIssueIndex(issues) {
  const hnIds = new Set(), legacyTitles = new Set();
  for (const issue of issues) {
    const id = (issue.body || "").match(/(?:### Hacker News Thread\s+|\*\*HN Thread:\*\*\s*)https?:\/\/news\.ycombinator\.com\/item\?id=(\d+)/i)?.[1];
    if (id) hnIds.add(id);
    else legacyTitles.add(issue.title.toLowerCase());
  }
  return { hnIds, legacyTitles };
}

export function issueAlreadyExists(candidate, index) {
  return index.hnIds.has(String(candidate.id)) || index.legacyTitles.has(`[game]: ${candidate.gameName}`.toLowerCase());
}
