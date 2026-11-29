import React, { createContext, useContext, useEffect, useState } from 'react';
import { subscribe } from '../services/storage';
import { getSettings, updateSettings } from '../services/settings';

const ThemeContext = createContext(null);

// Light theme — original Campus OS palette (green primary scale,
// white cards, slate ink text, pale green canvas).
const LIGHT = {
  page: '#F1F7F2',
  bar: '#FFFFFF',
  card: '#FFFFFF',
  cardAlt: '#74C69D',
  text: '#0F172A',
  sub: '#94A3B8',
  line: '#B7E4C7', // soft mint outlines (was black — borders removed per design pass)
  nav: '#FFFFFF',
  hero: '#1B4332',
  heroAlt: '#2D6A4F',
  heroText: '#FFFFFF',
  input: '#FFFFFF',
};

// Dark theme — derived from the same palette's 900/800/700 shades.
const DARK = {
  page: '#081C15',
  bar: '#1B4332',
  card: '#1B4332',
  cardAlt: '#2D6A4F',
  text: '#FFFFFF',
  sub: '#94A3B8',
  line: '#B7E4C7', // soft mint outlines (was black — borders removed per design pass)
  nav: '#1B4332',
  hero: '#2D6A4F',
  heroAlt: '#2D6A4F',
  heroText: '#FFFFFF',
  input: '#081C15',
};

/**
 * Light/dark theme tokens. Surfaces read colors from `t` (inline style)
 * so theming works identically on native and web; accent colors from
 * tailwind.config.js stay constant.
 */
export function ThemeProvider({ children }) {
  const [mode, setMode] = useState('light');

  // Load persisted preference once storage is ready (settings key appears
  // after the seed runs; poll the cache via subscription instead).
  useEffect(
    () =>
      subscribe(() => {
        const s = getSettings();
        setMode(s.theme === 'dark' ? 'dark' : 'light');
      }),
    [],
  );

  useEffect(() => {
    const s = getSettings();
    if (s) setMode(s.theme === 'dark' ? 'dark' : 'light');
  }, []);

  const setTheme = async (next) => {
    const mode2 = next === 'dark' ? 'dark' : 'light';
    setMode(mode2);
    await updateSettings({ theme: mode2 });
  };

  const value = {
    mode,
    setTheme,
    isDark: mode === 'dark',
    t: mode === 'dark' ? DARK : LIGHT,
  };

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

export default ThemeContext;
