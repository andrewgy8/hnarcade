/**
 * Custom DocItem Layout with screenshot support.
 * Swizzled from @docusaurus/theme-classic
 */
import React, { useEffect } from 'react';
import clsx from 'clsx';
import { useWindowSize } from '@docusaurus/theme-common';
import { useDoc } from '@docusaurus/plugin-content-docs/client';
import useBaseUrl from '@docusaurus/useBaseUrl';
import DocItemPaginator from '@theme/DocItem/Paginator';
import DocVersionBanner from '@theme/DocVersionBanner';
import DocVersionBadge from '@theme/DocVersionBadge';
import DocItemFooter from '@theme/DocItem/Footer';
import DocItemTOCMobile from '@theme/DocItem/TOC/Mobile';
import DocItemTOCDesktop from '@theme/DocItem/TOC/Desktop';
import DocItemContent from '@theme/DocItem/Content';
import DocBreadcrumbs from '@theme/DocBreadcrumbs';
import ContentVisibility from '@theme/ContentVisibility';
import {RelatedGames} from '@site/src/components/GameShelf';
import { trackEvent, trackGameView } from '@site/src/utils/analytics';
import GameNewsletterSignup from '@site/src/components/GameNewsletterSignup';
import styles from './styles.module.css';

function isExternalUrl(url: string): boolean {
  return url.startsWith('http://') || url.startsWith('https://');
}

function useDocTOC() {
  const { frontMatter, toc } = useDoc();
  const windowSize = useWindowSize();
  const hidden = frontMatter.hide_table_of_contents;
  const canRender = !hidden && toc.length > 0;
  const mobile = canRender ? <DocItemTOCMobile /> : undefined;
  const desktop =
    canRender && (windowSize === 'desktop' || windowSize === 'ssr') ? (
      <DocItemTOCDesktop />
    ) : undefined;
  return {
    hidden,
    mobile,
    desktop,
  };
}

function GameScreenshot() {
  const { frontMatter, metadata } = useDoc();
  const screenshot = frontMatter.screenshot as string | undefined;

  const screenshotUrl = screenshot
    ? (isExternalUrl(screenshot) ? screenshot : useBaseUrl(screenshot))
    : null;

  if (!screenshotUrl) {
    return null;
  }

  return (
    <div className={styles.screenshotContainer}>
      <img
        src={screenshotUrl}
        alt={`${metadata.title} screenshot`}
        className={styles.screenshot}
        loading="eager"
      />
    </div>
  );
}

export default function DocItemLayout({ children }: { children: React.ReactNode }) {
  const docTOC = useDocTOC();
  const { metadata } = useDoc();
  const isGamePage = metadata.id.startsWith('games/');

  useEffect(() => {
    if (isGamePage) trackGameView(metadata.title, metadata.permalink);
  }, [isGamePage, metadata.title, metadata.permalink]);

  function trackPlay(event: React.MouseEvent<HTMLElement>) {
    if (event.type === 'auxclick' && event.button !== 1) return;
    const link = event.target instanceof Element
      ? event.target.closest<HTMLAnchorElement>('a.arcade-play')
      : null;
    if (link) {
      trackEvent('play_game', {
        game_title: metadata.title,
        game_path: metadata.permalink,
        game_domain: link.hostname,
        transport_type: 'beacon',
      });
    }
  }

  return (
    <div className="row">
      <div className={clsx('col', !docTOC.hidden && styles.docItemCol)}>
        <ContentVisibility metadata={metadata} />
        <DocVersionBanner />
        <div className={styles.docItemContainer}>
          <article
            onClick={isGamePage ? trackPlay : undefined}
            onAuxClick={isGamePage ? trackPlay : undefined}>
            <DocBreadcrumbs />
            <DocVersionBadge />
            <GameScreenshot />
            {docTOC.mobile}
            <DocItemContent>{children}</DocItemContent>
            {isGamePage && <RelatedGames id={metadata.id} />}
            {isGamePage && <GameNewsletterSignup gameTitle={metadata.title} />}
            <DocItemFooter />
          </article>
          {!isGamePage && <DocItemPaginator />}
        </div>
      </div>
      {docTOC.desktop && <div className="col col--3">{docTOC.desktop}</div>}
    </div>
  );
}
