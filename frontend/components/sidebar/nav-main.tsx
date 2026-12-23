"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import type { NavGroup, UserRole } from "@/lib/navigation";

interface NavMainProps {
  readonly groups: readonly NavGroup[];
  readonly userRole: string;
}

export function NavMain({ groups, userRole }: NavMainProps) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const role = userRole as UserRole;

  return (
    <>
      {groups.map((group) => {
        if (group.roles && !group.roles.includes(role)) {
          return null;
        }
        const visibleItems = group.items.filter((item) => item.roles.includes(role));
        if (visibleItems.length === 0) {
          return null;
        }

        return (
          <SidebarGroup
            key={group.label}
            className="px-2 py-2.5 group-data-[collapsible=icon]:py-1.5"
          >
            <SidebarGroupLabel className="mb-1 h-6 text-[11px] uppercase tracking-wider group-data-[collapsible=icon]:-mt-6 group-data-[collapsible=icon]:mb-0">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {visibleItems.map((item) => {
                  const isActive =
                    item.url === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname === item.url || pathname.startsWith(`${item.url}/`);
                  const Icon = item.icon;

                  return (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={item.title}
                        className="h-9 group-data-[collapsible=icon]:size-8!"
                      >
                        <Link href={item.url} onClick={() => setOpenMobile(false)}>
                          <Icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                      {item.kbd && (
                        <SidebarMenuBadge className="text-muted-foreground font-mono text-[10px] font-medium top-2!">
                          ⌘{item.kbd}
                        </SidebarMenuBadge>
                      )}
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        );
      })}
    </>
  );
}
