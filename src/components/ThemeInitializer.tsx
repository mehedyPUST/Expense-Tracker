'use client';

import { useLayoutEffect } from 'react';

export function ThemeInitializer() {
  useLayoutEffect(() => {
    try {
      const mode = window.localStorage.getItem('wafir_theme_mode');
      const root = document.documentElement;
      if (mode === 'dark') {
        root.classList.add('dark');
        root.classList.remove('classic');
      } else if (mode === 'classic') {
        root.classList.add('classic');
        root.classList.remove('dark');
      } else {
        root.classList.remove('dark', 'classic');
      }
    } catch {
      // Ignore storage access errors in restricted contexts
    }
  }, []);

  return null;
}
