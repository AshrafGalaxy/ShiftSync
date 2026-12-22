"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Bell, Menu, ChevronRight, AlertTriangle, CheckCircle2, AlertCircle, ExternalLink } from "lucide-react";
import { format } from "date-fns";

import { createClient } from "@/utils/supabase/client";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Sidebar } from "@/components/Sidebar";
import { Toaster } from "@/components/ui/sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// Admin-only routes — faculty and students get redirected away from these
const ADMIN_ONLY_ROUTES = [
    "/dashboard/resources",
    "/dashboard/history",
    "/dashboard/manage",
];

function isAdminOnlyRoute(pathname: string): boolean {
    if (pathname === "/dashboard") return true;
    return ADMIN_ONLY_ROUTES.some(
        (route) => pathname === route || pathname.startsWith(`${route}/`)
    );
}

const pageMetaMap: Record<string, { title: string; sub: string }> = {
    "/dashboard":           { title: "Overview",            sub: "AI engine, data ingestion & system health" },
    "/dashboard/timetable": { title: "Master Timetable",    sub: "View and export the generated schedule" },
    "/dashboard/student":   { title: "My Schedule",         sub: "Your batch timetable" },
    "/dashboard/resources": { title: "Resource Heatmap",    sub: "Room and faculty utilisation analysis" },
    "/dashboard/history":   { title: "Generation History",  sub: "All past timetable runs and results" },
    "/dashboard/faculty":   { title: "Faculty",             sub: "Faculty profiles and workload overview" },
    "/dashboard/manage":    { title: "Data Manager",        sub: "Bulk edit rooms, faculty and workloads" },
    "/dashboard/guide":     { title: "Documentation",       sub: "How to use ShiftSync effectively" },
    "/dashboard/settings":  { title: "Settings",            sub: "Account and institution preferences" },
};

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
        t.includes("declined") || t.includes("failed") ? "error"
            : t.includes("request") || t.includes("warning") ? "warning"
                : "success";
    const title =
        t === "substitute_request" ? "Substitute request"
            : t === "substitute_accepted" ? "Substitute accepted"
                : t === "substitute_declined" ? "Substitute declined"
                    : t === "timetable_generated" ? "Timetable published"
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
    const [isSidebarOpen, setSidebarOpen] = useState(true);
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

    // Fetch auth/profile/institution once on mount + react to auth state changes
    const loadIdentity = useCallback(async () => {
        const { data: { user } } = await supabase.auth.getUser();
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
        const initTimer = setTimeout(() => { void loadIdentity(); }, 0);
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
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

    // Close sidebar on mobile navigation + enforce role-based route gating
    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            if (typeof window !== "undefined" && window.innerWidth < 768) {
                setSidebarOpen(false);
            }
        });

        if (roleLoaded) {
            if (userRole === "faculty" && (isAdminOnlyRoute(pathname) || pathname === "/dashboard/student" || pathname.startsWith("/dashboard/student/"))) {
                router.replace("/dashboard/faculty");
            } else if (userRole === "student" && (isAdminOnlyRoute(pathname) || pathname === "/dashboard/faculty" || pathname.startsWith("/dashboard/faculty/"))) {
                router.replace("/dashboard/student");
            }
        }

        return () => cancelAnimationFrame(frame);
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
                } catch { /* ignore storage errors */ }
                if (data) setDbNotifications(data.map(mapDbNotification));
            }
        };
        void fetchPersisted();

        const channel = supabase
            .channel(`header-notifs:${userId}`)
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` },
                (payload) => {
                    const mapped = mapDbNotification(payload.new as {
                        id: string;
                        type?: string | null;
                        message: string;
                        is_read?: boolean | null;
                        created_at?: string | null;
                    });
                    setDbNotifications((prev) => (prev.some((n) => n.id === mapped.id) ? prev : [mapped, ...prev].slice(0, 20)));
                }
            )
            .on(
                "postgres_changes",
                { event: "UPDATE", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` },
                (payload) => {
                    const mapped = mapDbNotification(payload.new as {
                        id: string;
                        type?: string | null;
                        message: string;
                        is_read?: boolean | null;
                        created_at?: string | null;
                    });
                    setDbNotifications((prev) => prev.map((n) => (n.id === mapped.id ? mapped : n)));
                }
            )
            .subscribe();

        return () => {
            cancelled = true;
            void supabase.removeChannel(channel);
        };
    }, [userId, supabase]);

    // Fetch live institution system alerts (admin only, once per institutionId)
    useEffect(() => {
        if (!institutionId || userRole !== "admin") {
            return;
        }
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
                        overflowCount = schedule.filter((s: { needs_room_assignment?: boolean }) => s.needs_room_assignment).length;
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
            } catch { /* silent */ }
        };

        void fetchSystemAlerts();
        return () => { cancelled = true; };
    }, [institutionId, userRole, supabase]);

    const visibleSystemAlerts = institutionId && userRole === "admin" ? systemAlerts : [];
    const notifications: HeaderNotification[] = [
        ...dbNotifications,
        ...visibleSystemAlerts.map((a) => ({ ...a, isRead: seenSystemHash === systemHash && Boolean(systemHash) })),
    ];
    const unreadCount = notifications.filter((n) => !n.isRead).length;

    const handlePopoverOpenChange = async (open: boolean) => {
        setNotifOpen(open);
        if (!open) return;

        if (userId && systemHash && seenSystemHash !== systemHash) {
            setSeenSystemHash(systemHash);
            try { localStorage.setItem(`notif_seen_${userId}`, systemHash); } catch { /* ignore */ }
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

    const pageMeta = pageMetaMap[pathname] ?? { title: "Dashboard", sub: "ShiftSync" };

    return (
        // ── Root: exact viewport height, no page-level scroll ──────────────
        <div className="h-screen overflow-hidden bg-slate-50 dark:bg-slate-950 flex flex-row">
            <Toaster position="top-right" richColors />

            {/* Sidebar — role-aware */}
            <Sidebar
                isOpen={isSidebarOpen}
                onToggle={setSidebarOpen}
                institutionName={institutionName}
                userEmail={userEmail}
                userRole={userRole}
                userName={userName}
            />

            {/* ── Main content column ────────────────────────────────────── */}
            <div className="flex-1 flex flex-col overflow-hidden min-w-0 print:overflow-visible">

                {/* ── Top header ──────────────────────────────────────────── */}
                <header className="h-14 shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-950/70 backdrop-blur-md flex items-center justify-between px-4 md:px-6 z-30 print:hidden">

                    {/* Left — hamburger + page breadcrumb */}
                    <div className="flex items-center gap-3 min-w-0">
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Toggle sidebar"
                            onClick={() => setSidebarOpen(!isSidebarOpen)}
                            className="shrink-0 h-8 w-8 text-slate-500 hover:text-slate-900 dark:hover:text-slate-50"
                        >
                            <Menu className="w-4 h-4" />
                        </Button>

                        <div className="hidden md:flex items-center gap-1.5 min-w-0">
                            <Link
                                href={
                                    userRole === "faculty"
                                        ? "/dashboard/faculty"
                                        : userRole === "student"
                                            ? "/dashboard/student"
                                            : "/dashboard"
                                }
                                className="text-sm font-semibold text-slate-400 dark:text-slate-500 hover:text-violet-600 dark:hover:text-violet-400 transition-colors shrink-0"
                            >
                                ShiftSync
                            </Link>
                            <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-700 shrink-0" />
                            <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
                                {pageMeta.title}
                            </span>
                        </div>
                    </div>

                    {/* Right — theme toggle + notification bell */}
                    <div className="flex items-center gap-2 shrink-0">
                        <ThemeToggle />

                        <Popover open={notifOpen} onOpenChange={(o: boolean) => { void handlePopoverOpenChange(o); }}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Notifications"
                                    className="relative h-8 w-8 text-slate-500 hover:text-slate-900 dark:hover:text-slate-50"
                                >
                                    <Bell className="w-4 h-4" />
                                    {unreadCount > 0 && (
                                        <motion.span
                                            initial={{ scale: 0 }}
                                            animate={{ scale: 1 }}
                                            className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500 border-2 border-white dark:border-slate-950"
                                        />
                                    )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent align="end" className="w-80 p-0 shadow-xl border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                                {/* Header */}
                                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
                                    <div className="flex items-center gap-2">
                                        <Bell className="w-4 h-4 text-slate-500" />
                                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-50">Notifications</span>
                                        {unreadCount > 0 && (
                                            <span className="text-[10px] font-bold bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 px-1.5 py-0.5 rounded-full">{unreadCount} new</span>
                                        )}
                                    </div>
                                </div>

                                {/* Items */}
                                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                                    {notifications.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center py-10 text-slate-400 gap-2">
                                            <CheckCircle2 className="w-8 h-8 opacity-40" />
                                            <p className="text-sm font-medium">All clear — no issues</p>
                                        </div>
                                    ) : notifications.map(n => (
                                        <div
                                            key={n.id}
                                            className={`flex items-start gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer ${
                                                n.type === "error" ? "border-l-2 border-red-400" :
                                                n.type === "warning" ? "border-l-2 border-amber-400" :
                                                "border-l-2 border-emerald-400"
                                            }`}
                                            onClick={() => { if (n.link) { router.push(n.link); setNotifOpen(false); } }}
                                        >
                                            <div className="mt-0.5 shrink-0">
                                                {n.type === "error" && <AlertCircle className="w-4 h-4 text-red-500" />}
                                                {n.type === "warning" && <AlertTriangle className="w-4 h-4 text-amber-500" />}
                                                {n.type === "success" && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">{n.title}</p>
                                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{n.body}</p>
                                                {n.ts && <p className="text-[10px] text-slate-400 dark:text-slate-600 mt-1">{n.ts}</p>}
                                            </div>
                                            {n.link && <ExternalLink className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />}
                                        </div>
                                    ))}
                                </div>
                            </PopoverContent>
                        </Popover>
                    </div>
                </header>

                {/* ── Page content: the ONLY scrollable element ─────────── */}
                <div className="flex-1 overflow-y-auto p-4 md:p-6 print:p-0 print:overflow-visible">
                    <motion.div
                        key={pathname}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                    >
                        {children}
                    </motion.div>
                </div>
            </div>
        </div>
    );
}
