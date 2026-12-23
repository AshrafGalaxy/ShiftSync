"use client";

import { useTheme } from "@/components/theme-provider";
import { Settings2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  THEME_PRESET_OPTIONS,
  useLayoutPreferences,
  type ContentLayout,
  type NavbarStyle,
  type SidebarCollapsible,
  type SidebarVariant,
  type ThemePreset,
} from "@/stores/layout-preferences";

export function LayoutControls() {
  const { theme, setTheme } = useTheme();
  const themePreset = useLayoutPreferences((s) => s.themePreset);
  const contentLayout = useLayoutPreferences((s) => s.contentLayout);
  const navbarStyle = useLayoutPreferences((s) => s.navbarStyle);
  const sidebarVariant = useLayoutPreferences((s) => s.sidebarVariant);
  const sidebarCollapsible = useLayoutPreferences((s) => s.sidebarCollapsible);
  const setThemePreset = useLayoutPreferences((s) => s.setThemePreset);
  const setContentLayout = useLayoutPreferences((s) => s.setContentLayout);
  const setNavbarStyle = useLayoutPreferences((s) => s.setNavbarStyle);
  const setSidebarVariant = useLayoutPreferences((s) => s.setSidebarVariant);
  const setSidebarCollapsible = useLayoutPreferences((s) => s.setSidebarCollapsible);
  const resetPreferences = useLayoutPreferences((s) => s.resetPreferences);

  const handleReset = () => {
    resetPreferences();
    setTheme("system");
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="size-8" aria-label="Layout preferences">
          <Settings2 className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <div className="flex flex-col gap-4">
          <div className="space-y-1">
            <h4 className="text-sm leading-none font-medium">Preferences</h4>
            <p className="text-muted-foreground text-xs">Customize workspace layout and theme.</p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-medium">Theme Preset</Label>
              <Select
                value={themePreset}
                onValueChange={(value) => setThemePreset(value as ThemePreset)}
              >
                <SelectTrigger size="sm" className="w-full text-xs">
                  <SelectValue placeholder="Select preset" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {THEME_PRESET_OPTIONS.map((preset) => (
                      <SelectItem key={preset.value} value={preset.value} className="text-xs">
                        <span className="flex items-center gap-2">
                          <span
                            className="size-2.5 rounded-full border"
                            style={{ backgroundColor: preset.swatch }}
                          />
                          {preset.label}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium">Theme Mode</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                className="w-full"
                value={theme ?? "system"}
                onValueChange={(value) => {
                  if (value) setTheme(value);
                }}
              >
                <ToggleGroupItem value="light" className="flex-1 text-xs">
                  Light
                </ToggleGroupItem>
                <ToggleGroupItem value="dark" className="flex-1 text-xs">
                  Dark
                </ToggleGroupItem>
                <ToggleGroupItem value="system" className="flex-1 text-xs">
                  System
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium">Page Layout</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                className="w-full"
                value={contentLayout}
                onValueChange={(value) => {
                  if (value) setContentLayout(value as ContentLayout);
                }}
              >
                <ToggleGroupItem value="centered" className="flex-1 text-xs">
                  Centered
                </ToggleGroupItem>
                <ToggleGroupItem value="full-width" className="flex-1 text-xs">
                  Full Width
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium">Navbar Behavior</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                className="w-full"
                value={navbarStyle}
                onValueChange={(value) => {
                  if (value) setNavbarStyle(value as NavbarStyle);
                }}
              >
                <ToggleGroupItem value="sticky" className="flex-1 text-xs">
                  Sticky
                </ToggleGroupItem>
                <ToggleGroupItem value="scroll" className="flex-1 text-xs">
                  Scroll
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium">Sidebar Style</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                className="w-full"
                value={sidebarVariant}
                onValueChange={(value) => {
                  if (value) setSidebarVariant(value as SidebarVariant);
                }}
              >
                <ToggleGroupItem value="inset" className="flex-1 text-xs">
                  Inset
                </ToggleGroupItem>
                <ToggleGroupItem value="sidebar" className="flex-1 text-xs">
                  Sidebar
                </ToggleGroupItem>
                <ToggleGroupItem value="floating" className="flex-1 text-xs">
                  Floating
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium">Sidebar Collapse</Label>
              <ToggleGroup
                size="sm"
                spacing={0}
                variant="outline"
                type="single"
                className="w-full"
                value={sidebarCollapsible}
                onValueChange={(value) => {
                  if (value) setSidebarCollapsible(value as SidebarCollapsible);
                }}
              >
                <ToggleGroupItem value="icon" className="flex-1 text-xs">
                  Icon
                </ToggleGroupItem>
                <ToggleGroupItem value="offcanvas" className="flex-1 text-xs">
                  OffCanvas
                </ToggleGroupItem>
              </ToggleGroup>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full text-xs"
              onClick={handleReset}
            >
              Restore Defaults
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
