"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemePreset = "default" | "tangerine" | "soft-pop" | "brutalist";
export type ContentLayout = "centered" | "full-width";
export type NavbarStyle = "sticky" | "scroll";
export type SidebarVariant = "inset" | "sidebar" | "floating";
export type SidebarCollapsible = "icon" | "offcanvas";

export interface LayoutPreferencesState {
  themePreset: ThemePreset;
  contentLayout: ContentLayout;
  navbarStyle: NavbarStyle;
  sidebarVariant: SidebarVariant;
  sidebarCollapsible: SidebarCollapsible;
  setThemePreset: (preset: ThemePreset) => void;
  setContentLayout: (layout: ContentLayout) => void;
  setNavbarStyle: (style: NavbarStyle) => void;
  setSidebarVariant: (variant: SidebarVariant) => void;
  setSidebarCollapsible: (collapsible: SidebarCollapsible) => void;
  resetPreferences: () => void;
}

export const THEME_PRESET_OPTIONS: readonly { value: ThemePreset; label: string; swatch: string }[] = [
  { value: "default", label: "Neutral", swatch: "oklch(0.205 0 0)" },
  { value: "tangerine", label: "Tangerine", swatch: "oklch(0.64 0.17 36.44)" },
  { value: "soft-pop", label: "Soft Pop", swatch: "oklch(0.5106 0.2301 276.9656)" },
  { value: "brutalist", label: "Brutalist", swatch: "oklch(0.6489 0.237 26.9728)" },
];

const DEFAULTS = {
  themePreset: "default" as ThemePreset,
  contentLayout: "centered" as ContentLayout,
  navbarStyle: "sticky" as NavbarStyle,
  sidebarVariant: "inset" as SidebarVariant,
  sidebarCollapsible: "icon" as SidebarCollapsible,
};

export function applyThemePresetToDom(preset: ThemePreset): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (preset === "default") {
    root.removeAttribute("data-theme-preset");
  } else {
    root.setAttribute("data-theme-preset", preset);
  }
}

export const useLayoutPreferences = create<LayoutPreferencesState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      setThemePreset: (themePreset) => {
        applyThemePresetToDom(themePreset);
        set({ themePreset });
      },
      setContentLayout: (contentLayout) => set({ contentLayout }),
      setNavbarStyle: (navbarStyle) => set({ navbarStyle }),
      setSidebarVariant: (sidebarVariant) => set({ sidebarVariant }),
      setSidebarCollapsible: (sidebarCollapsible) => set({ sidebarCollapsible }),
      resetPreferences: () => {
        applyThemePresetToDom(DEFAULTS.themePreset);
        set({ ...DEFAULTS });
      },
    }),
    {
      name: "shiftsync_layout_prefs",
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyThemePresetToDom(state.themePreset);
        }
      },
    }
  )
);
