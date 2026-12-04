"use client";

import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";

export type StudioTheme = "light" | "dark";

const STORAGE_KEY = "studio-theme";
const EVENT = "studio-theme-change";

function readTheme(): StudioTheme {
  try {
    return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useStudioTheme() {
  const theme = useSyncExternalStore<StudioTheme>(subscribe, readTheme, () => "light");

  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-studio-theme", theme);
  }, [theme]);

  const setTheme = useCallback((next: StudioTheme) => {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage unavailable; theme applies for this session only.
    }
    document.documentElement.setAttribute("data-studio-theme", next);
    window.dispatchEvent(new Event(EVENT));
  }, []);

  const toggleTheme = useCallback(() => setTheme(readTheme() === "dark" ? "light" : "dark"), [setTheme]);

  return { theme, setTheme, toggleTheme };
}
