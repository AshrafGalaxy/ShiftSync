"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { EllipsisVertical, LogOut, Settings, Shield } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { createClient } from "@/utils/supabase/client";

interface NavUserProps {
  readonly name: string;
  readonly email: string;
  readonly role: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  return parts
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function NavUser({ name, email, role }: NavUserProps) {
  const { isMobile } = useSidebar();
  const router = useRouter();
  const supabase = createClient();
  const initials = getInitials(name || "User");
  const roleLabel =
    role === "admin" ? "Admin" : role === "faculty" ? "Faculty" : role === "student" ? "Student" : "Member";

  const handleSignOut = async () => {
    try {
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith("tt_cache_"))
        .forEach((k) => sessionStorage.removeItem(k));
    } catch {
      /* ignore storage errors */
    }

    try {
      localStorage.removeItem("force_tt_refresh");
      Object.keys(localStorage)
        .filter((k) => k.startsWith("pinned_classes_") || k.startsWith("notif_seen_"))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* ignore storage errors */
    }

    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <Avatar className="size-8 rounded-lg">
                <AvatarFallback className="bg-muted text-foreground rounded-lg text-xs font-medium">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">{name || "User"}</span>
                <span className="text-muted-foreground truncate text-xs">{email}</span>
              </div>
              <EllipsisVertical className="ml-auto size-4" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuLabel className="p-0 font-normal">
              <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                <Avatar className="size-8 rounded-lg">
                  <AvatarFallback className="bg-muted text-foreground rounded-lg text-xs font-medium">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-medium">{name || "User"}</span>
                    <Badge variant="secondary" className="h-4 px-1.5 text-[10px] font-medium">
                      {roleLabel}
                    </Badge>
                  </div>
                  <span className="text-muted-foreground truncate text-xs">{email}</span>
                </div>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/settings">
                  <Settings />
                  Settings
                </Link>
              </DropdownMenuItem>
              {role === "admin" && (
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/manage">
                    <Shield />
                    Data Manager
                  </Link>
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => void handleSignOut()}>
              <LogOut />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
