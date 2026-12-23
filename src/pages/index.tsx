import type {ReactNode} from 'react';
import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import {useHistory} from '@docusaurus/router';
import GameShelf, {useGames} from '@site/src/components/GameShelf';
import {featured, type Game} from '@site/src/utils/discovery';
import {trackEvent} from '@site/src/utils/analytics';
import Layout from '@theme/Layout';

import styles from './index.module.css';

function HomepageHeader({games}: {games: Game[]}) {
  const {siteConfig} = useDocusaurusContext();
  const history = useHistory();
  const gameCount = Math.floor(games.length / 10) * 10;
  function surprise() {
    const game = games[Math.floor(Math.random() * games.length)];
    if (!game) return;
    trackEvent('select_game', {
      source: 'surprise', game_path: game.path, game_title: game.title,
    });
    history.push(game.path);
  }
  return (
    <header className={styles.heroBanner}>
      {/* decorative corner brackets */}
      <div className={styles.cornerTopLeft} />
      <div className={styles.cornerTopRight} />
      <div className={styles.cornerBottomLeft} />
      <div className={styles.cornerBottomRight} />

      <div className={styles.heroContent}>
        <h1 className={styles.heroTitle}>{siteConfig.title}</h1>
        <p className={styles.heroSubtitle}>{siteConfig.tagline}</p>
        <p className={styles.heroCount}>{gameCount}+ games and counting</p>
        <div className={styles.divider} />
        <div className={styles.buttons}>
          <Link
            className={styles.arcadeButtonPrimary}
            to="/games/category/games">
            Browse Games
          </Link>
          <button type="button" className={styles.arcadeButtonSecondary}
            disabled={!games.length} onClick={surprise}>
            Surprise me
          </button>
          <Link
            className={styles.arcadeButtonSecondary}
            to="/games/submit">
            Submit a Game
          </Link>
        </div>
        <Link className={styles.articleLink} to="/year-one">
          New: A year of Show HN games, and the top 5 of 2026 &rarr;
        </Link>
      </div>
    </header>
  );
}

export default function Home(): ReactNode {
  const games = useGames();
  const {recent, top} = featured(games);
  return (
    <Layout
      description="A directory of games from Hacker News Show HN posts."
      wrapperClassName={styles.homepageWrapper}>
      <HomepageHeader games={games} />
      <main className={styles.collections}>
        <GameShelf title="Recently added" games={recent} source="recent" />
        <GameShelf title="Top on Hacker News" games={top} source="top" />
      </main>
    </Layout>
  );
}
