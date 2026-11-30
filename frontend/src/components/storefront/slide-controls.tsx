'use client';

import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import styles from './slide-controls.module.css';

/**
 * Controls for a photo slideshow (home hero, login and sign-up panel): pill dots, then pause, previous
 * and next as round buttons. White, for the darkened lower edge of a photo. When `autoplay` is on, the
 * active pill fills over `durationMs` and `onTimerEnd` moves to the next photo, so the bar is the timer.
 */
export function SlideControls({
  labels,
  active,
  onSelect,
  autoplay,
  paused = false,
  stopped = false,
  durationMs,
  onTimerEnd,
  onTogglePause,
  controlsId,
  className,
}: {
  /** One name per photo, read by screen readers. */
  labels: readonly string[];
  active: number;
  onSelect: (index: number) => void;
  autoplay: boolean;
  /** Timer on hold for any reason (hover, focus, hidden tab, pause button). */
  paused?: boolean;
  /** The pause button is on; picks its icon and label. */
  stopped?: boolean;
  durationMs: number;
  onTimerEnd?: () => void;
  /** Shows the pause button (WCAG 2.2.2) while `autoplay` is on. */
  onTogglePause?: () => void;
  /** Id of the element the controls change. */
  controlsId?: string;
  className?: string;
}) {
  const count = labels.length;
  const step = (delta: number) => onSelect((active + delta + count) % count);

  return (
    <div className={[styles.root, className].filter(Boolean).join(' ')}>
      <div role="group" aria-label="Chọn ảnh" className={styles.dots}>
        {labels.map((label, i) => {
          const current = i === active;
          return (
            <button
              key={label}
              type="button"
              aria-label={`Ảnh ${i + 1}: ${label}`}
              aria-current={current ? 'true' : undefined}
              aria-controls={controlsId}
              onClick={() => onSelect(i)}
              className={styles.dot}
            >
              <span aria-hidden="true" className={styles.pill}>
                {current && (
                  <span
                    // New key per slide restarts the fill animation.
                    key={`${i}-${active}`}
                    className={styles.fill}
                    data-running={autoplay}
                    data-paused={paused}
                    style={{ ['--slide-ms' as string]: `${durationMs}ms` }}
                    onAnimationEnd={autoplay ? onTimerEnd : undefined}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div className={styles.buttons}>
        {autoplay && onTogglePause && (
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={stopped ? 'Chạy tiếp trình chiếu' : 'Tạm dừng trình chiếu'}
            className={styles.button}
          >
            {stopped ? <Play className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" /> : <Pause className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />}
          </button>
        )}
        <button type="button" onClick={() => step(-1)} aria-label="Ảnh trước" aria-controls={controlsId} className={`${styles.button} ${styles.arrow}`}>
          <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => step(1)} aria-label="Ảnh sau" aria-controls={controlsId} className={`${styles.button} ${styles.arrow}`}>
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
