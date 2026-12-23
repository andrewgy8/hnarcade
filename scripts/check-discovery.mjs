import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {join} from 'node:path';

function page(route) {
  const path = join('build', route);
  return readFileSync(existsSync(path + '.html') ? path + '.html' : join(path, 'index.html'), 'utf8');
}

function checkShelf(html, title, count) {
  const section = html.split('aria-label="' + title + '"')[1]?.split('</section>')[0];
  assert.ok(section, 'Missing ' + title);
  const paths = Array.from(section.matchAll(/href="([^"]+)"/g), match => match[1]);
  assert.equal(paths.length, count, title);
  assert.equal(new Set(paths).size, count, 'Duplicate recommendation in ' + title);
  return paths;
}

const home = page('/');
checkShelf(home, 'Recently added', 6);
checkShelf(home, 'Top on Hacker News', 6);
assert.match(home, /Surprise me/i);

const route = '/games/games/three-pins';
const game = page(route);
const actions = game.match(/<a\b[^>]*arcade-play[^>]*>/g) ?? [];
assert.equal(actions.length, 1);
assert.match(actions[0], /href="https:\/\/threepins\.golf\/?"/);
assert.ok(!checkShelf(game, 'Related games', 3).includes(route));
assert.doesNotMatch(page('/games/how-it-works'), /class="arcade-play"/);
