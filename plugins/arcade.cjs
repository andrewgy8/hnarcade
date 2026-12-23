const fs = require('node:fs/promises');
const path = require('node:path');
const matter = require('gray-matter');

// Keep the Markdown files authoritative. Docusaurus supplies titles and permalinks.
module.exports = function arcade({siteDir}) {
  const dir = path.join(siteDir, 'docs/games');
  return {
    name: 'arcade',
    getPathsToWatch: () => [path.join(dir, '*.{md,mdx}')],
    async loadContent() {
      const files = (await fs.readdir(dir)).filter(file => /\.mdx?$/.test(file));
      const entries = await Promise.all(files.map(async file => {
        const {data} = matter(await fs.readFile(path.join(dir, file), 'utf8'));
        const {dateAdded, screenshot, points, tags} = data;
        return ['games/' + path.parse(file).name, {
          title: data.title || path.parse(file).name,
          date: Date.parse(dateAdded) || 0,
          points: Number(points) || 0,
          screenshot,
          tags: (Array.isArray(tags) ? tags : []).map(tag => typeof tag === 'string' ? tag : tag.label),
        }];
      }));
      return Object.fromEntries(entries);
    },
    contentLoaded({content, actions}) {
      actions.setGlobalData(content);
    },
  };
};
