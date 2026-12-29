// Spatial D-Pad navigation helper for Android TV remotes and keyboard-only users
export function installTvDpadNavigation(isEnabled: () => boolean): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (!isEnabled()) return;
    if (
      e.key !== 'ArrowUp' &&
      e.key !== 'ArrowDown' &&
      e.key !== 'ArrowLeft' &&
      e.key !== 'ArrowRight'
    ) {
      return;
    }

    const active = document.activeElement as HTMLElement | null;
    if (active) {
      const tag = active.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (tag === 'INPUT') {
        const type = (active as HTMLInputElement).type;
        if (
          (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
          type !== 'range' &&
          type !== 'checkbox' &&
          type !== 'radio'
        ) {
          return;
        }
        if (type === 'range' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          return;
        }
      }
    }

    const focusables = Array.from(
      document.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]'
      )
    ).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 4 && r.height > 4 && window.getComputedStyle(el).visibility !== 'hidden';
    });

    if (focusables.length === 0) return;
    if (!active || !focusables.includes(active)) {
      e.preventDefault();
      focusables[0].focus();
      return;
    }

    const src = active.getBoundingClientRect();
    const sx = src.left + src.width / 2;
    const sy = src.top + src.height / 2;

    let best: HTMLElement | null = null;
    let bestScore = Infinity;

    for (const cand of focusables) {
      if (cand === active) continue;
      const r = cand.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = cx - sx;
      const dy = cy - sy;

      let primary = 0;
      let ortho = 0;
      if (e.key === 'ArrowRight') {
        if (dx <= 6) continue;
        primary = dx;
        ortho = Math.abs(dy);
      } else if (e.key === 'ArrowLeft') {
        if (dx >= -6) continue;
        primary = -dx;
        ortho = Math.abs(dy);
      } else if (e.key === 'ArrowDown') {
        if (dy <= 6) continue;
        primary = dy;
        ortho = Math.abs(dx);
      } else if (e.key === 'ArrowUp') {
        if (dy >= -6) continue;
        primary = -dy;
        ortho = Math.abs(dx);
      }

      const score = primary + ortho * 2.4;
      if (score < bestScore) {
        bestScore = score;
        best = cand;
      }
    }

    if (best) {
      e.preventDefault();
      best.focus({ preventScroll: false });
      best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
}
