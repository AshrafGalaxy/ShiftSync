"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { format } from "date-fns";

import { createClient } from "@/utils/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/sidebar/app-sidebar";
import { SearchDialog } from "@/components/header/search-dialog";
import { LayoutControls } from "@/components/header/layout-controls";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  PAGE_META_MAP,
  isAdminOnlyRoute,
} from "@/lib/navigation";
import { useLayoutPreferences } from "@/stores/layout-preferences";
import { cn } from "@/lib/utils";

interface HeaderNotification {
  id: string;
  source: "db" | "system";
  type: "error" | "warning" | "success";
  title: string;
  body: string;
  ts?: string;
  link?: string;
  isRead: boolean;
}

function mapDbNotification(row: {
  id: string;
  type?: string | null;
  message: string;
  is_read?: boolean | null;
  created_at?: string | null;
}): HeaderNotification {
  const t = row.type ?? "";
  const kind: "error" | "warning" | "success" =
    t.includes("declined") || t.includes("failed")
      ? "error"
      : t.includes("request") || t.includes("warning")
        ? "warning"
        : "success";
  const title =
    t === "substitute_request"
      ? "Substitute request"
      : t === "substitute_accepted"
        ? "Substitute accepted"
        : t === "substitute_declined"
          ? "Substitute declined"
          : t === "timetable_generated"
            ? "Timetable published"
            : "Notification";
  return {
    id: `db:${row.id}`,
    source: "db",
    type: kind,
    title,
    body: row.message,
    ts: row.created_at ? format(new Date(row.created_at), "MMM d, h:mm a") : undefined,
    link: t.startsWith("substitute_") ? "/dashboard/faculty" : "/dashboard/timetable",
    isRead: Boolean(row.is_read),
  };
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [institutionName, setInstitutionName] = useState("ShiftSync");
  const [userId, setUserId] = useState<string | null>(null);
  const [institutionId, setInstitutionId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState("");
  const [userRole, setUserRole] = useState<string>("user");
  const [roleLoaded, setRoleLoaded] = useState(false);
  const [userName, setUserName] = useState<string>("User");
  const [dbNotifications, setDbNotifications] = useState<HeaderNotification[]>([]);
  const [systemAlerts, setSystemAlerts] = useState<HeaderNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [systemHash, setSystemHash] = useState("");
  const [seenSystemHash, setSeenSystemHash] = useState("");
  const notifHashRef = useRef("");
  const pathname = usePathname();
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const contentLayout = useLayoutPreferences((s) => s.contentLayout);
  const navbarStyle = useLayoutPreferences((s) => s.navbarStyle);

  // Fetch auth/profile/institution once on mount + react to auth state changes
  const loadIdentity = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setUserId(null);
      setInstitutionId(null);
      setRoleLoaded(true);
      router.push("/login");
      return;
    }

    setUserId(user.id);
    setUserEmail(user.email || "");

    const { data: profile } = await supabase
      .from("profiles")
      .select("institution_id, role, full_name")
      .eq("id", user.id)
      .maybeSingle();

    if (profile) {
      const role = profile.role ?? "user";
      setUserRole(role);
      setUserName(profile.full_name || "User");
      setInstitutionId(profile.institution_id ?? null);

      if (profile.institution_id) {
        const { data: institution } = await supabase
          .from("institutions")
          .select("name")
          .eq("id", profile.institution_id)
          .maybeSingle();
        if (institution?.name) setInstitutionName(institution.name);
      }
    }
    setRoleLoaded(true);
  }, [router, supabase]);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      void loadIdentity();
    }, 0);
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setUserId(null);
        setInstitutionId(null);
        setDbNotifications([]);
        setSystemAlerts([]);
        router.push("/login");
      } else if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        void loadIdentity();
      }
    });
    return () => {
      clearTimeout(initTimer);
      subscription.unsubscribe();
    };
  }, [loadIdentity, router, supabase]);

  // Enforce role-based route gating
  useEffect(() => {
    if (!roleLoaded) return;
    if (
      userRole === "faculty" &&
      (isAdminOnlyRoute(pathname) ||
        pathname === "/dashboard/student" ||
        pathname.startsWith("/dashboard/student/"))
    ) {
      router.replace("/dashboard/faculty");
    } else if (
      userRole === "student" &&
      (isAdminOnlyRoute(pathname) ||
        pathname === "/dashboard/faculty" ||
        pathname.startsWith("/dashboard/faculty/"))
    ) {
      router.replace("/dashboard/student");
    }
  }, [pathname, roleLoaded, userRole, router]);

  // Load persisted notifications + subscribe to Realtime inserts/updates
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    const fetchPersisted = async () => {
      const { data } = await supabase
        .from("notifications")
        .select("id, type, message, is_read, created_at")
        .eq("recipient_id", userId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (!cancelled) {
        try {
          const storedSeen = localStorage.getItem(`notif_seen_${userId}`);
          if (storedSeen) setSeenSystemHash(storedSeen);
        } catch {
          /* ignore storage errors */
        }
        if (data) setDbNotifications(data.map(mapDbNotification));
      }
    };
    void fetchPersisted();

    const channel = supabase
      .channel(`header-notifs:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const mapped = mapDbNotification(
            payload.new as {
              id: string;
              type?: string | null;
              message: string;
              is_read?: boolean | null;
              created_at?: string | null;
            }
          );
          setDbNotifications((prev) =>
            prev.some((n) => n.id === mapped.id) ? prev : [mapped, ...prev].slice(0, 20)
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        (payload) => {
          const mapped = mapDbNotification(
            payload.new as {
              id: string;
              type?: string | null;
              message: string;
              is_read?: boolean | null;
              created_at?: string | null;
            }
          );
          setDbNotifications((prev) => prev.map((n) => (n.id === mapped.id ? mapped : n)));
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [userId, supabase]);

  // Fetch live institution system alerts (admin only)
  useEffect(() => {
    if (!institutionId || userRole !== "admin") return;
    let cancelled = false;

    const fetchSystemAlerts = async () => {
      try {
        const [{ data: latest }, roomRes, facRes] = await Promise.all([
          supabase
            .from("generated_timetables")
            .select("id, status, created_at, matrix_data")
            .eq("institution_id", institutionId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from("rooms")
            .select("*", { count: "exact", head: true })
            .eq("institution_id", institutionId)
            .eq("is_archived", false),
          supabase
            .from("faculty_settings")
            .select("*", { count: "exact", head: true })
            .eq("institution_id", institutionId)
            .eq("is_archived", false),
        ]);

        if (cancelled) return;

        const alerts: HeaderNotification[] = [];
        let overflowCount = 0;

        if (latest) {
          const ts = format(new Date(latest.created_at), "MMM d, h:mm a");
          if (latest.status === "failed") {
            alerts.push({
              id: `sys:gen-fail:${latest.id}`,
              source: "system",
              type: "error",
              title: "Last generation failed",
              body: "Check the engine logs for diagnostics.",
              ts,
              link: "/dashboard/history",
              isRead: false,
            });
          } else if (latest.status === "success_with_overflow") {
            const raw = latest.matrix_data;
            const schedule = Array.isArray(raw) ? raw : (raw?.schedule ?? []);
            overflowCount = schedule.filter(
              (s: { needs_room_assignment?: boolean }) => s.needs_room_assignment
            ).length;
            alerts.push({
              id: `sys:overflow:${latest.id}:${overflowCount}`,
              source: "system",
              type: "warning",
              title: `${overflowCount} ghost-room slot(s)`,
              body: "Some classes have no matching room. Assign rooms in Data Manager.",
              ts,
              link: "/dashboard/timetable",
              isRead: false,
            });
          } else if (latest.status === "success") {
            alerts.push({
              id: `sys:gen-ok:${latest.id}`,
              source: "system",
              type: "success",
              title: "Timetable ready",
              body: `Generated ${ts} — all constraints satisfied.`,
              ts,
              link: "/dashboard/timetable",
              isRead: false,
            });
          }
        }

        if (!roomRes.count) {
          alerts.push({
            id: "sys:no-rooms",
            source: "system",
            type: "error",
            title: "No active rooms configured",
            body: "Add at least one active room before generating.",
            link: "/dashboard/manage",
            isRead: false,
          });
        }
        if (!facRes.count) {
          alerts.push({
            id: "sys:no-fac",
            source: "system",
            type: "error",
            title: "No active faculty configured",
            body: "Add at least one active faculty member before generating.",
            link: "/dashboard/manage",
            isRead: false,
          });
        }

        const newHash = `${latest?.id ?? "none"}|${latest?.status ?? "none"}|${overflowCount}|${latest?.created_at ?? ""}|${roomRes.count ?? 0}|${facRes.count ?? 0}`;
        if (newHash === notifHashRef.current) return;
        notifHashRef.current = newHash;
        setSystemHash(newHash);
        setSystemAlerts(alerts);
      } catch {
        /* silent */
      }
    };

    void fetchSystemAlerts();
    return () => {
      cancelled = true;
    };
  }, [institutionId, userRole, supabase]);

  const visibleSystemAlerts = institutionId && userRole === "admin" ? systemAlerts : [];
  const notifications: HeaderNotification[] = [
    ...dbNotifications,
    ...visibleSystemAlerts.map((a) => ({
      ...a,
      isRead: seenSystemHash === systemHash && Boolean(systemHash),
    })),
  ];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handlePopoverOpenChange = async (open: boolean) => {
    setNotifOpen(open);
    if (!open) return;

    if (userId && systemHash && seenSystemHash !== systemHash) {
      setSeenSystemHash(systemHash);
      try {
        localStorage.setItem(`notif_seen_${userId}`, systemHash);
      } catch {
        /* ignore */
      }
    }

    const unreadDbIds = dbNotifications
      .filter((n) => !n.isRead)
      .map((n) => n.id.replace(/^db:/, ""));
    if (userId && unreadDbIds.length > 0) {
      setDbNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("recipient_id", userId)
        .in("id", unreadDbIds);
    }
  };

  const pageMeta = PAGE_META_MAP[pathname] ?? { title: "Dashboard", sub: "ShiftSync" };

  return (
    <SidebarProvider
      style={
        {
          "--sidebar-width": "calc(var(--spacing) * 64)",
        } as React.CSSProperties
      }
    >
      <AppSidebar
        institutionName={institutionName}
        userName={userName}
        userEmail={userEmail}
        userRole={userRole}
      />
      <SidebarInset
        data-content-layout={contentLayout}
        className="min-w-0 overflow-x-clip print:m-0 print:overflow-visible print:shadow-none"
      >
        <header
          data-navbar-style={navbarStyle}
          className={cn(
            "flex h-12 shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 print:hidden",
            navbarStyle === "sticky" &&
              "bg-background/60 sticky top-0 z-40 overflow-hidden rounded-t-[inherit] backdrop-blur-md"
          )}
        >
          <div className="flex w-full items-center justify-between px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <SidebarTrigger className="-ml-1" />
              <Separator
                orientation="vertical"
                className="mx-1 data-[orientation=vertical]:h-4"
              />
              <span className="truncate text-sm font-medium tracking-tight">
                {pageMeta.title}
              </span>
              <Separator
                orientation="vertical"
                className="mx-1 hidden data-[orientation=vertical]:h-4 sm:block"
              />
              <SearchDialog userRole={userRole} />
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <Popover
                open={notifOpen}
                onOpenChange={(o: boolean) => {
                  void handlePopoverOpenChange(o);
                }}
              >
                <PopoverTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Notifications"
                    className="relative size-8"
                  >
                    <Bell className="size-4" />
                    {unreadCount > 0 && (
                      <span className="bg-destructive ring-background absolute top-1.5 right-1.5 size-2 rounded-full ring-2" />
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-80 overflow-hidden p-0">
                  <div className="flex items-center justify-between border-b px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Bell className="text-muted-foreground size-4" />
                      <span className="text-sm font-medium">Notifications</span>
                    </div>
                    {unreadCount > 0 && (
                      <Badge variant="secondary" className="text-[10px] font-medium tabular-nums">
                        {unreadCount} new
                      </Badge>
                    )}
                  </div>

                  <ScrollArea className="max-h-80">
                    {notifications.length === 0 ? (
                      <div className="text-muted-foreground flex flex-col items-center justify-center gap-2 py-10">
                        <CheckCircle2 className="size-7 opacity-40" />
                        <p className="text-sm">All clear — no issues</p>
                      </div>
                    ) : (
                      <div className="divide-y">
                        {notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            className="hover:bg-muted/60 flex w-full items-start gap-3 px-4 py-3 text-left transition-colors"
                            onClick={() => {
                              if (n.link) {
                                router.push(n.link);
                                setNotifOpen(false);
                              }
                            }}
                          >
                            <div className="mt-0.5 shrink-0">
                              {n.type === "error" && (
                                <AlertCircle className="text-destructive size-4" />
                              )}
                              {n.type === "warning" && (
                                <AlertTriangle className="size-4 text-amber-500" />
                              )}
                              {n.type === "success" && (
                                <CheckCircle2 className="size-4 text-emerald-500" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs leading-tight font-medium">{n.title}</p>
                              <p className="text-muted-foreground mt-0.5 text-[11px] leading-snug">
                                {n.body}
                              </p>
                              {n.ts && (
                                <p className="text-muted-foreground/70 mt-1 text-[10px] tabular-nums">
                                  {n.ts}
                                </p>
                              )}
                            </div>
                            {n.link && (
                              <ExternalLink className="text-muted-foreground mt-0.5 size-3 shrink-0" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </PopoverContent>
              </Popover>

              <LayoutControls />
              <ThemeToggle />
            </div>
          </div>
        </header>

        <div
          className={cn(
            "h-full w-full p-4 md:p-6 print:p-0",
            contentLayout === "centered" && "mx-auto max-w-screen-2xl"
          )}
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
