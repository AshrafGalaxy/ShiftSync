"use client";

import * as React from "react";

export type ThemeValue = "light" | "dark" | "system";

export interface ThemeContextValue {
  theme: string;
  resolvedTheme: string | undefined;
  systemTheme: "light" | "dark" | undefined;
  themes: string[];
  setTheme: (value: React.SetStateAction<string>) => void;
}

export interface ThemeProviderProps {
  children: React.ReactNode;
  attribute?: string;
  defaultTheme?: string;
  enableSystem?: boolean;
  disableTransitionOnChange?: boolean;
  storageKey?: string;
  themes?: string[];
}

const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";
const DEFAULT_THEMES = ["light", "dark"];
const ThemeContext = React.createContext<ThemeContextValue | undefined>(undefined);

const storeListeners = new Set<() => void>();

function notifyThemeListeners() {
  for (const listener of storeListeners) {
    listener();
  }
}

function createStorageSubscriber(storageKey: string) {
  return (callback: () => void): (() => void) => {
    storeListeners.add(callback);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === storageKey) {
        callback();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      storeListeners.delete(callback);
      window.removeEventListener("storage", onStorage);
    };
  };
}

function subscribeSystemTheme(callback: () => void): () => void {
  const mql = window.matchMedia(DARK_MEDIA_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getSystemSnapshot(): "light" | "dark" {
  return window.matchMedia(DARK_MEDIA_QUERY).matches ? "dark" : "light";
}

function disableTransitionsTemporarily(): () => void {
  const style = document.createElement("style");
  style.appendChild(
    document.createTextNode(
      "*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}"
    )
  );
  document.head.appendChild(style);
  return () => {
    window.getComputedStyle(document.body);
    window.setTimeout(() => {
      style.remove();
    }, 1);
  };
}

export function ThemeProvider({
  children,
  attribute = "class",
  defaultTheme = "system",
  enableSystem = true,
  disableTransitionOnChange = false,
  storageKey = "theme",
  themes = DEFAULT_THEMES,
}: ThemeProviderProps) {
  const getThemeSnapshot = React.useCallback(() => {
    try {
      return window.localStorage.getItem(storageKey) || defaultTheme;
    } catch {
      return defaultTheme;
    }
  }, [storageKey, defaultTheme]);

  const subscribeStorage = React.useMemo(
    () => createStorageSubscriber(storageKey),
    [storageKey]
  );

  const theme = React.useSyncExternalStore(
    subscribeStorage,
    getThemeSnapshot,
    () => defaultTheme
  );

  const systemTheme = React.useSyncExternalStore(
    subscribeSystemTheme,
    getSystemSnapshot,
    () => "light" as const
  );

  const resolvedTheme = theme === "system" && enableSystem ? systemTheme : theme;
  const availableThemes = React.useMemo(
    () => (enableSystem ? [...themes, "system"] : [...themes]),
    [enableSystem, themes]
  );

  React.useEffect(() => {
    const cleanup = disableTransitionOnChange ? disableTransitionsTemporarily() : null;
    const root = document.documentElement;
    const target = resolvedTheme === "dark" ? "dark" : "light";

    if (attribute === "class") {
      root.classList.remove(...themes);
      root.classList.add(target);
    } else {
      root.setAttribute(attribute, target);
    }
    root.style.colorScheme = target;

    return () => {
      cleanup?.();
    };
  }, [attribute, disableTransitionOnChange, resolvedTheme, themes]);

  const setTheme = React.useCallback(
    (value: React.SetStateAction<string>) => {
      const current = getThemeSnapshot();
      const next = typeof value === "function" ? value(current) : value;
      try {
        window.localStorage.setItem(storageKey, next);
      } catch {
        // Storage unavailable (e.g. private browsing restrictions)
      }
      notifyThemeListeners();
    },
    [getThemeSnapshot, storageKey]
  );

  const contextValue = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      systemTheme: enableSystem ? systemTheme : undefined,
      themes: availableThemes,
      setTheme,
    }),
    [availableThemes, enableSystem, resolvedTheme, setTheme, systemTheme, theme]
  );

  return <ThemeContext.Provider value={contextValue}>{children}</ThemeContext.Provider>;
}

const FALLBACK_THEME: ThemeContextValue = {
  theme: "system",
  resolvedTheme: undefined,
  systemTheme: undefined,
  themes: [],
  setTheme: () => {},
};

export function useTheme(): ThemeContextValue {
  return React.useContext(ThemeContext) ?? FALLBACK_THEME;
}
