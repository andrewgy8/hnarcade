// Promote the existing Markdown link at build time. Keep the source table
// intact for the scraper, screenshot scripts and readers on GitHub.
module.exports = function playLink() {
  return (tree, file) => {
    if (!/(^|[/\\])docs[/\\]games[/\\]/.test(file.path)) return;
    const nodes = tree.children;
    const table = nodes.find(node => node.type === 'table');
    if (!table) return;
    const rows = table.children;
    const index = rows.findIndex(row => {
      const label = row.children[0]?.children[0];
      return (label?.value ?? label?.children?.[0]?.value) === 'Play';
    });
    const link = rows[index]?.children[1]?.children.find(node => node.type === 'link');
    if (!link || !/^https?:\/\//i.test(link.url)) return;

    rows.splice(index, 1);
    const destination = new URL(link.url).hostname;
    link.children = [{type: 'text', value: '▶ Play Game'}];
    link.data = {hProperties: {className: ['arcade-play']}};
    const action = {
      type: 'paragraph',
      children: [link, {type: 'text', value: '  ' + destination}],
    };

    // Move a short About paragraph up, preserving longer sections and their anchors.
    const position = nodes.indexOf(table);
    const about = nodes[position + 1];
    if (about?.type === 'heading' && about.children[0]?.value === 'About' &&
        nodes[position + 2]?.type === 'paragraph' && nodes.length === position + 3) {
      const [heading, description] = nodes.splice(position + 1, 2);
      nodes.splice(position, 0, heading, description, action);
    } else {
      nodes.splice(position, 0, action);
    }
  };
};
