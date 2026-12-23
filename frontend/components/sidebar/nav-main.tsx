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
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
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
                      >
                        <Link href={item.url} onClick={() => setOpenMobile(false)}>
                          <Icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                      {item.kbd && (
                        <SidebarMenuBadge className="text-muted-foreground font-mono text-[10px] font-medium">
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
