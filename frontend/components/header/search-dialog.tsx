"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "@/components/theme-provider";
import { Monitor, Moon, Search, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { SIDEBAR_NAV_GROUPS, type UserRole } from "@/lib/navigation";

interface SearchDialogProps {
  readonly userRole: string;
}

export function SearchDialog({ userRole }: SearchDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const router = useRouter();
  const { setTheme } = useTheme();
  const role = userRole as UserRole;

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === "j" || e.key === "k") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const visibleGroups = React.useMemo(
    () =>
      SIDEBAR_NAV_GROUPS.filter((g) => !g.roles || g.roles.includes(role))
        .map((g) => ({
          label: g.label,
          items: g.items.filter((item) => item.roles.includes(role)),
        }))
        .filter((g) => g.items.length > 0),
    [role]
  );

  const handleOpenChange = (value: boolean) => {
    setOpen(value);
    if (!value) setQuery("");
  };

  const navigate = (url: string) => {
    handleOpenChange(false);
    router.push(url);
  };

  const switchTheme = (mode: "light" | "dark" | "system") => {
    handleOpenChange(false);
    setTheme(mode);
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => handleOpenChange(true)}
        className="text-muted-foreground hover:text-foreground h-8 gap-2 px-2 font-normal"
      >
        <Search className="size-4" />
        <span className="hidden sm:inline">Search</span>
        <kbd className="bg-muted text-muted-foreground hidden h-5 items-center gap-0.5 rounded border px-1.5 font-mono text-[10px] font-medium select-none sm:inline-flex">
          ⌘K
        </kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={handleOpenChange}>
        <Command>
          <CommandInput
            placeholder="Search pages or actions..."
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            {visibleGroups.map((group, idx) => (
              <React.Fragment key={group.label}>
                {idx > 0 && <CommandSeparator />}
                <CommandGroup heading={group.label}>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <CommandItem
                        key={item.id}
                        value={`${group.label} ${item.title}`}
                        onSelect={() => navigate(item.url)}
                      >
                        <Icon />
                        <span>{item.title}</span>
                        {item.kbd && <CommandShortcut>⌘{item.kbd}</CommandShortcut>}
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </React.Fragment>
            ))}
            <CommandSeparator />
            <CommandGroup heading="Appearance">
              <CommandItem value="theme light mode" onSelect={() => switchTheme("light")}>
                <Sun />
                <span>Light theme</span>
              </CommandItem>
              <CommandItem value="theme dark mode" onSelect={() => switchTheme("dark")}>
                <Moon />
                <span>Dark theme</span>
              </CommandItem>
              <CommandItem value="theme system mode" onSelect={() => switchTheme("system")}>
                <Monitor />
                <span>System theme</span>
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
