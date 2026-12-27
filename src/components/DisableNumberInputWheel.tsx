'use client';

import { useEffect } from 'react';

/**
 * Globally prevents mousewheel scrolling from changing focused numeric inputs
 * while still allowing the page or modal container to scroll normally.
 */
export function DisableNumberInputWheel() {
  useEffect(() => {
    const handleWheel = (event: WheelEvent) => {
      const active = document.activeElement;
      if (
        active instanceof HTMLInputElement &&
        active.type === 'number' &&
        event.target instanceof Node &&
        (event.target === active || active.contains(event.target))
      ) {
        active.blur();
      }
    };

    document.addEventListener('wheel', handleWheel, { capture: true, passive: true });
    return () => {
      document.removeEventListener('wheel', handleWheel, { capture: true });
    };
  }, []);

  return null;
}
