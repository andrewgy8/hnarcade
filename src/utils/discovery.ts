export type Game = {
  id: string;
  title: string;
  path: string;
  date: number;
  points: number;
  screenshot?: string;
  tags: string[];
};

export function featured(games: Game[]) {
  const recent = games.filter(g => g.date).sort((a, b) =>
    b.date - a.date || b.points - a.points).slice(0, 6);
  const top = games.filter(g => g.points > 0).sort((a, b) =>
    b.points - a.points || b.date - a.date).slice(0, 6);
  return {recent, top};
}

export function related(games: Game[], id: string) {
  const current = games.find(game => game.id === id);
  if (!current) return [];

  // Genre matches should outweigh the default browser/free tags.
  const weight = (tag: string) => ['browser', 'free'].includes(tag) ? 1 : 3;
  return games.filter(game => game.id !== id)
    .map(game => ({
      game,
      score: game.tags.reduce((sum, tag) =>
        sum + (current.tags.includes(tag) ? weight(tag) : 0), 0),
    }))
    .filter(match => match.score > 0)
    .sort((a, b) => b.score - a.score || b.game.points - a.game.points ||
      b.game.date - a.game.date)
    .slice(0, 3)
    .map(match => match.game);
}
