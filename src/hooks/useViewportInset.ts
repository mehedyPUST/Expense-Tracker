'use client';

import { useEffect } from 'react';

/**
 * Keeps `--wafir-kb-inset` synced to the mobile virtual keyboard / visual
 * viewport bottom offset so fixed viewport toasts always stay visible.
 */
export function useViewportInset(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    const root = document.documentElement;
    const vv = window.visualViewport;

    const update = () => {
      if (!vv) {
        root.style.setProperty('--wafir-kb-inset', '0px');
        return;
      }
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      root.style.setProperty('--wafir-kb-inset', `${inset}px`);
    };

    update();
    if (!vv) return;

    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    window.addEventListener('orientationchange', update);

    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      window.removeEventListener('orientationchange', update);
      root.style.setProperty('--wafir-kb-inset', '0px');
    };
  }, [active]);
}
