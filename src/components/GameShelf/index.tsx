import React from 'react';
import Link from '@docusaurus/Link';
import {usePluginData} from '@docusaurus/useGlobalData';
import {useAllDocsData} from '@docusaurus/plugin-content-docs/client';
import {trackEvent} from '@site/src/utils/analytics';
import {related, type Game} from '@site/src/utils/discovery';
import styles from './styles.module.css';

export function useGames(): Game[] {
  const data = usePluginData('arcade') as Record<string, Omit<Game, 'id' | 'path'>>;
  const docs = useAllDocsData().default.versions[0].docs;
  return docs.filter(doc => data[doc.id]).map(doc => ({
    ...data[doc.id], id: doc.id, path: doc.path,
  }));
}

export function RelatedGames({id}: {id: string}) {
  return <GameShelf title="Related games" source="related" games={related(useGames(), id)} />;
}

export default function GameShelf({title, games, source}: {
  title: string;
  games: Game[];
  source: 'recent' | 'top' | 'related';
}) {
  if (!games.length) return null;
  return (
    <section className={styles.shelf} aria-label={title}>
      <h2>{title}</h2>
      <div className={styles.grid}>
        {games.map(game => (
          <Link key={game.id} to={game.path} className={styles.tile}
            onClick={() => trackEvent('select_game', {
              game_path: game.path, game_title: game.title, source,
            })}>
            {game.screenshot
              ? <img loading="lazy" alt="" src={game.screenshot} />
              : <span className={styles.placeholder} aria-hidden="true">▶</span>}
            <strong>{game.title}</strong>
            {source === 'top' && <small>{game.points} HN points</small>}
            {source === 'recent' && <small>{new Date(game.date).toISOString().slice(0, 10)}</small>}
          </Link>
        ))}
      </div>
    </section>
  );
}
