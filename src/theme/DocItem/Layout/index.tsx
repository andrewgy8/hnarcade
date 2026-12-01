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
import { trackGameView } from '@site/src/utils/analytics';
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
        loading="lazy"
      />
    </div>
  );
}

export default function DocItemLayout({ children }: { children: React.ReactNode }) {
  const docTOC = useDocTOC();
  const { metadata } = useDoc();
  const isGamePage = metadata.id.startsWith('games/');

  // Track game views
  useEffect(() => {
    // Only track pages under /games/ route (not "How It Works" or other pages)
    if (metadata.permalink.startsWith('/games/') && !metadata.permalink.includes('/tags')) {
      trackGameView(metadata.title, metadata.permalink);
    }
  }, [metadata.title, metadata.permalink]);

  return (
    <div className="row">
      <div className={clsx('col', !docTOC.hidden && styles.docItemCol)}>
        <ContentVisibility metadata={metadata} />
        <DocVersionBanner />
        <div className={styles.docItemContainer}>
          <article>
            <DocBreadcrumbs />
            <DocVersionBadge />
            <GameScreenshot />
            {docTOC.mobile}
            <DocItemContent>{children}</DocItemContent>
            {isGamePage && <GameNewsletterSignup gameTitle={metadata.title} />}
            <DocItemFooter />
          </article>
          <DocItemPaginator />
        </div>
      </div>
      {docTOC.desktop && <div className="col col--3">{docTOC.desktop}</div>}
    </div>
  );
}
