import type {ReactNode} from 'react';
import {trackEvent} from '@site/src/utils/analytics';
import styles from './styles.module.css';

/**
 * Compact newsletter signup shown at the bottom of every game page.
 * Posts to the same Buttondown embed endpoint as the banner and /newsletter page.
 */
export default function GameNewsletterSignup({gameTitle}: {gameTitle: string}): ReactNode {
  return (
    <aside className={styles.signup} aria-label="Newsletter signup">
      <div className={styles.text}>
        <p className={styles.heading}>Liked {gameTitle}?</p>
        <p className={styles.subheading}>
          Get the month's best indie games from Hacker News in one email.
        </p>
      </div>
      <form
        action="https://buttondown.email/api/emails/embed-subscribe/andrewgy8"
        method="post"
        target="popupwindow"
        className={styles.form}
        onSubmit={() => trackEvent('newsletter_signup', {location: 'game_page', game_title: gameTitle})}
      >
        <input type="hidden" name="tag" value="" />
        <input
          type="email"
          name="email"
          placeholder="your@email.com"
          aria-label="Email address"
          required
          className={styles.emailInput}
        />
        <button type="submit" className={styles.subscribeButton}>
          Subscribe
        </button>
      </form>
    </aside>
  );
}
