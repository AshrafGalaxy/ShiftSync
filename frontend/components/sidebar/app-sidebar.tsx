"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShiftSyncIcon } from "@/components/brand/ShiftSyncIcon";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import {
  SIDEBAR_NAV_GROUPS,
  getHomeHrefForRole,
  type UserRole,
} from "@/lib/navigation";
import {
  useLayoutPreferences,
  type SidebarCollapsible,
  type SidebarVariant,
} from "@/stores/layout-preferences";
import { NavMain } from "./nav-main";
import { NavUser } from "./nav-user";

interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  readonly institutionName?: string;
  readonly userName?: string;
  readonly userEmail?: string;
  readonly userRole?: string;
  readonly variantOverride?: SidebarVariant;
  readonly collapsibleOverride?: SidebarCollapsible;
}

export function AppSidebar({
  institutionName = "ShiftSync",
  userName = "User",
  userEmail = "",
  userRole = "user",
  variantOverride,
  collapsibleOverride,
  ...props
}: AppSidebarProps) {
  const router = useRouter();
  const sidebarVariant = useLayoutPreferences((s) => s.sidebarVariant);
  const sidebarCollapsible = useLayoutPreferences((s) => s.sidebarCollapsible);
  const homeHref = getHomeHrefForRole(userRole);

  // Role-gated keyboard shortcuts: Cmd/Ctrl + 1..6
  React.useEffect(() => {
    const allItems = SIDEBAR_NAV_GROUPS.flatMap((g) => g.items);
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const match = allItems.find((item) => item.kbd === e.key);
      if (!match || !match.roles.includes(userRole as UserRole)) return;
      e.preventDefault();
      router.push(match.url);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router, userRole]);

  return (
    <Sidebar
      variant={variantOverride ?? sidebarVariant}
      collapsible={collapsibleOverride ?? sidebarCollapsible}
      {...props}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              size="lg"
              tooltip={
                institutionName && institutionName !== "ShiftSync"
                  ? `ShiftSync · ${institutionName}`
                  : "ShiftSync"
              }
              className="gap-2.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 [&_svg]:size-8!"
            >
              <Link href={homeHref}>
                <ShiftSyncIcon size={32} variant="tile" className="size-8 shrink-0 rounded-lg" />
                <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
                  <span className="truncate font-semibold tracking-tight">ShiftSync</span>
                  <span className="text-muted-foreground truncate text-xs">{institutionName}</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain groups={SIDEBAR_NAV_GROUPS} userRole={userRole} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser name={userName} email={userEmail} role={userRole} />
      </SidebarFooter>
    </Sidebar>
  );
}
