"use client";

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Calendar, MapPin, Clock, Search, Send, UserX, AlertTriangle,
    CheckCircle2, Loader2, Wifi, BookOpen, Bell, ThumbsUp, ThumbsDown,
    RefreshCw, Users, ChevronRight, CalendarDays, Briefcase, Filter,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";

// ── Types ──────────────────────────────────────────────────────────────
interface TimetableSlot {
    faculty_id: string;
    faculty_name?: string;
    workload_id: string;
    subject: string;
    room: string;
    type: string;
    day: string;
    time_slot: number;
    target_groups: string[];
    division?: string;
    is_online: boolean;
}

interface SubstituteCandidate {
    faculty_id: string;  // faculty_settings.id (DB UUID)
    profile_id?: string | null; // profiles.id — null for demo/CSV faculty
    name: string;
    email: string;
    current_load: number;
    status: string;
}

interface Notification {
    id: string;
    type: string;
    message: string;
    metadata: Record<string, unknown> | null;
    is_read: boolean;
    created_at: string;
    sender_id: string;
}

interface SubRequest {
    id: string;
    subject_code: string;
    room: string;
    day: string;
    time_slot: number;
    status: string;
    created_at: string;
    requester: { full_name: string };
}

interface FacultyRecord {
    id: string;
    profile_id: string;
    shift_hours: number[];
    max_load_hrs: number;
    class_teacher_for: string | null;
    profiles: { full_name: string; id: string } | null;
    workload_count: number;
}

interface GenerationRecord {
    id: string;
    created_at: string;
    status: string;
    is_active: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const ALL_SLOTS = Array.from({ length: 10 }, (_, i) => i + 8); // 8–17

function formatTime(slot: number) {
    const h = slot % 12 === 0 ? 12 : slot % 12;
    const ampm = slot < 12 ? "AM" : "PM";
    return `${h}:00 ${ampm}`;
}

function getInitials(name: string) {
    return name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);
}

function shiftRange(hours: number[]) {
    if (!hours?.length) return "No shift";
    return `${formatTime(hours[0])} – ${formatTime(hours[hours.length - 1] + 1)}`;
}

function extractSlots(matrixData: unknown): TimetableSlot[] {
    if (!matrixData) return [];
    const md = matrixData as { schedule?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
    const raw = Array.isArray(md) ? md : (md?.schedule ?? Object.values(md ?? {}));
    if (!Array.isArray(raw)) return [];
    // Normalise field names from solver output
    return raw.map((s) => {
        const entry = s as Record<string, unknown>;
        return {
            ...(entry as unknown as TimetableSlot),
            target_groups: Array.isArray(entry.target_groups) ? (entry.target_groups as string[])
                : Array.isArray(entry.targets) ? (entry.targets as string[])
                : [],
        };
    });
}

// ── Slot type colour ────────────────────────────────────────────────────
function slotColor(slot: TimetableSlot) {
    if (slot.is_online) return "bg-indigo-500";
    if (slot.type === "Lab") return "bg-teal-500";
    if (slot.type === "Tutorial") return "bg-purple-500";
    return "bg-blue-500";
}

function slotBadgeClass(slot: TimetableSlot) {
    if (slot.is_online) return "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-200";
    if (slot.type === "Lab") return "bg-teal-50 dark:bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-200";
    return "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200";
}

// ══════════════════════════════════════════════════════════════════════════
// ── Admin: Faculty Directory ───────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════
function AdminFacultyDirectory() {
    const supabase = createClient();
    const [faculty, setFaculty] = useState<FacultyRecord[]>([]);
    const [generations, setGenerations] = useState<GenerationRecord[]>([]);
    const [selectedGenId, setSelectedGenId] = useState<string>("");
    const [allSlots, setAllSlots] = useState<TimetableSlot[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");
    const [viewingFaculty, setViewingFaculty] = useState<FacultyRecord | null>(null);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data: profile } = await supabase.from("profiles").select("institution_id").eq("id", user.id).single();
            if (!profile?.institution_id) return;

            // Fetch all faculty for this institution using institution_id directly
            // Colleague names come from get_institution_colleagues() because profiles_self blocks cross-user reads
            const [allFacRes, colleaguesRes, workloadRes] = await Promise.all([
                supabase
                    .from("faculty_settings")
                    .select("id, name, profile_id, shift_hours, max_load_hrs, class_teacher_for")
                    .eq("institution_id", profile.institution_id)
                    .eq("is_archived", false),
                supabase.rpc("get_institution_colleagues"),
                supabase
                    .from("workloads")
                    .select("faculty_id")
                    .eq("institution_id", profile.institution_id),
            ]);

            const colleagueMap = new Map<string, { id: string; full_name: string | null; role: string }>();
            const colleagueRows = (colleaguesRes.data ?? []) as Array<{ id: string; full_name: string | null; role: string }>;
            colleagueRows.forEach((c) => colleagueMap.set(c.id, c));

            const wMap: Record<string, number> = {};
            (workloadRes.data ?? []).forEach((w: { faculty_id: string }) => { wMap[w.faculty_id] = (wMap[w.faculty_id] || 0) + 1; });

            const enriched: FacultyRecord[] = (allFacRes.data ?? []).map((f) => {
                const prof = f.profile_id ? colleagueMap.get(f.profile_id) : undefined;
                return {
                    ...f,
                    profiles: {
                        id: prof?.id ?? "",
                        full_name: (prof?.role === "faculty" && prof?.full_name)
                            ? prof.full_name
                            : (f.name || `Faculty ${String(f.id).slice(0, 6)}`),
                    },
                    workload_count: wMap[f.id] || 0,
                };
            });
            setFaculty(enriched);

            // Fetch generation history
            const { data: gens } = await supabase
                .from("generated_timetables")
                .select("id, created_at, status, is_active")
                .eq("institution_id", profile.institution_id)
                .in("status", ["success", "success_with_overflow"])
                .order("created_at", { ascending: false })
                .limit(10);
            setGenerations(gens ?? []);

            // Default to latest active
            const active = (gens ?? []).find((g: { is_active?: boolean; id: string }) => g.is_active) ?? (gens ?? [])[0];
            if (active) {
                setSelectedGenId(active.id);
                await loadGeneration(active.id);
            }
        } finally {
            setIsLoading(false);
        }
    }, [supabase]);

    const loadGeneration = async (genId: string) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data: prof } = await supabase.from("profiles").select("institution_id").eq("id", user.id).single();
        if (!prof?.institution_id) return;
        const { data } = await supabase
            .from("generated_timetables")
            .select("matrix_data")
            .eq("id", genId)
            .eq("institution_id", prof.institution_id)
            .single();
        setAllSlots(extractSlots(data?.matrix_data));
    };

    useEffect(() => {
        const timer = setTimeout(() => { void fetchData(); }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    const handleGenChange = async (genId: string) => {
        setSelectedGenId(genId);
        await loadGeneration(genId);
    };

    const filtered = faculty.filter(f => {
        const name = (f.profiles?.full_name ?? "").toLowerCase();
        const div = f.class_teacher_for?.toLowerCase() ?? "";
        const q = searchQuery.toLowerCase();
        return name.includes(q) || div.includes(q);
    });

    const getFacultySlots = (facId: string): TimetableSlot[] =>
        allSlots.filter(s => s.faculty_id === facId);

    if (isLoading) return (
        <div className="h-[50vh] flex items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin text-violet-500" />
            <span className="text-sm">Loading faculty directory...</span>
        </div>
    );

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header bar */}
            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
                <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 flex-1 max-w-xs">
                    <Search className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                        type="text"
                        aria-label="Search faculty by name or division"
                        placeholder="Search by name or division..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="bg-transparent text-sm outline-none w-full text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                    />
                </div>
                {generations.length > 0 && (
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-slate-400 shrink-0" />
                        <select
                            className="text-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2 text-slate-700 dark:text-slate-300"
                            value={selectedGenId}
                            onChange={e => handleGenChange(e.target.value)}
                        >
                            {generations.map((g, i) => (
                                <option key={g.id} value={g.id}>
                                    {g.is_active ? "● " : ""}{format(new Date(g.created_at), "MMM d, yyyy · h:mm a")}
                                    {i === 0 ? " (Latest)" : ""}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-3 gap-4">
                {[
                    { label: "Total Faculty", value: faculty.length, icon: Users, color: "text-violet-500" },
                    { label: "Active Generation", value: generations.find(g => g.is_active) ? "Yes" : "None", icon: CalendarDays, color: "text-emerald-500" },
                    { label: "Slots Assigned", value: allSlots.length, icon: Briefcase, color: "text-blue-500" },
                ].map(stat => (
                    <div key={stat.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                        <stat.icon className={`w-4 h-4 ${stat.color} mb-2`} />
                        <p className="text-xl font-bold text-slate-900 dark:text-slate-50">{stat.value}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{stat.label}</p>
                    </div>
                ))}
            </div>

            {/* Faculty cards grid */}
            {filtered.length === 0 ? (
                <div className="text-center py-16 text-slate-400">
                    <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No faculty found</p>
                    <p className="text-sm mt-1">Add faculty in Data Manager → Faculty tab</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filtered.map((fac, idx) => {
                        const name = fac.profiles?.full_name ?? "Unknown Faculty";
                        const facSlots = getFacultySlots(fac.id);
                        const loadPct = Math.min(100, Math.round((facSlots.length / Math.max(fac.max_load_hrs, 1)) * 100));
                        return (
                            <motion.div
                                key={fac.id}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.04 }}
                                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 hover:shadow-md transition-all hover:border-violet-200 dark:hover:border-violet-800 group"
                            >
                                <div className="flex items-start justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="w-11 h-11 border-2 border-slate-100 dark:border-slate-800">
                                            <AvatarFallback className="bg-gradient-to-tr from-violet-600 to-indigo-600 text-white text-sm font-bold">
                                                {getInitials(name)}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <p className="font-semibold text-sm text-slate-900 dark:text-slate-50 leading-tight">{name}</p>
                                            {fac.class_teacher_for && (
                                                <Badge variant="secondary" className="mt-1 text-[10px] px-1.5 py-0">
                                                    CT: {fac.class_teacher_for}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                        facSlots.length > 0
                                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                                            : "bg-slate-100 text-slate-500 dark:bg-slate-800"
                                    }`}>
                                        {facSlots.length} slots
                                    </span>
                                </div>

                                <div className="space-y-2 text-xs text-slate-500 mb-4">
                                    <div className="flex items-center gap-1.5">
                                        <Clock className="w-3 h-3" />
                                        {shiftRange(fac.shift_hours)}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <Briefcase className="w-3 h-3" />
                                        {fac.workload_count} workloads · Max {fac.max_load_hrs}h/wk
                                    </div>
                                </div>

                                {/* Load bar */}
                                <div className="mb-4">
                                    <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                                        <span>Weekly load</span>
                                        <span>{facSlots.length}/{fac.max_load_hrs}h</span>
                                    </div>
                                    <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all ${
                                                loadPct >= 90 ? "bg-red-500" : loadPct >= 70 ? "bg-amber-500" : "bg-emerald-500"
                                            }`}
                                            style={{ width: `${loadPct}%` }}
                                        />
                                    </div>
                                </div>

                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="w-full text-xs border-slate-200 dark:border-slate-700 hover:border-violet-300 dark:hover:border-violet-700 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                                    onClick={() => setViewingFaculty(fac)}
                                    disabled={facSlots.length === 0}
                                >
                                    <CalendarDays className="w-3.5 h-3.5 mr-1.5" />
                                    {facSlots.length === 0 ? "No slots in this generation" : "View Timetable"}
                                    {facSlots.length > 0 && <ChevronRight className="w-3.5 h-3.5 ml-auto" />}
                                </Button>
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {/* Faculty Timetable Modal */}
            <Dialog open={!!viewingFaculty} onOpenChange={o => !o && setViewingFaculty(null)}>
                <DialogContent className="max-w-4xl w-full h-[85vh] flex flex-col p-0 overflow-hidden bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <DialogHeader className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
                        <DialogTitle className="flex items-center gap-3">
                            {viewingFaculty && (
                                <Avatar className="w-8 h-8">
                                    <AvatarFallback className="bg-gradient-to-tr from-violet-600 to-indigo-600 text-white text-xs font-bold">
                                        {getInitials(viewingFaculty.profiles?.full_name ?? "?")}
                                    </AvatarFallback>
                                </Avatar>
                            )}
                            {viewingFaculty?.profiles?.full_name ?? "Faculty"} — Weekly Timetable
                        </DialogTitle>
                        <DialogDescription>
                            {viewingFaculty?.class_teacher_for && `Class Teacher: ${viewingFaculty.class_teacher_for} · `}
                            Shift: {viewingFaculty ? shiftRange(viewingFaculty.shift_hours) : "—"}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="flex-1 overflow-auto p-6">
                        {viewingFaculty && (() => {
                            const facSlots = getFacultySlots(viewingFaculty.id);
                            const slotMap: Record<string, Record<number, TimetableSlot>> = {};
                            DAYS.forEach(d => { slotMap[d] = {}; });
                            facSlots.forEach(s => { if (slotMap[s.day]) slotMap[s.day][s.time_slot] = s; });

                            return (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs border-collapse">
                                        <thead>
                                            <tr>
                                                <th className="w-20 py-2 text-left text-slate-400 font-medium">Time</th>
                                                {DAYS.map(d => (
                                                    <th key={d} className="py-2 px-1 text-center text-slate-600 dark:text-slate-400 font-semibold">{d}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {ALL_SLOTS.map(slot => (
                                                <tr key={slot} className="border-t border-slate-100 dark:border-slate-800">
                                                    <td className="py-1.5 pr-3 text-slate-400 font-mono text-[10px] whitespace-nowrap">{formatTime(slot)}</td>
                                                    {DAYS.map(day => {
                                                        const s = slotMap[day]?.[slot];
                                                        return (
                                                            <td key={day} className="px-1 py-1 h-14">
                                                                {s ? (
                                                                    <div className={`h-full rounded-lg p-1.5 flex flex-col justify-between ${
                                                                        s.is_online ? "bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800"
                                                                        : s.type === "Lab" || s.type === "Practical" ? "bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800"
                                                                        : "bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800"
                                                                    }`}>
                                                                        <p className="font-bold text-[10px] text-slate-800 dark:text-slate-100 truncate leading-tight">{s.subject}</p>
                                                                        <div className="flex items-center justify-between mt-0.5">
                                                                            <span className="text-[9px] text-slate-500 truncate">{s.room}</span>
                                                                            <span className="text-[9px] text-slate-400 shrink-0 ml-1">{s.target_groups?.[0] ?? ""}</span>
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <div className="h-full rounded-lg bg-slate-50 dark:bg-slate-900/30 border border-dashed border-slate-100 dark:border-slate-800/50" />
                                                                )}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            );
                        })()}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

// ══════════════════════════════════════════════════════════════════════════
// ── Faculty: Personal Portal ───────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════
function FacultyPersonalPortal({
    profile,
    overrideAsId,   // Admin demo: skip profile_id lookup, load this faculty_settings.id directly
    overrideName,   // Admin demo: display name override
}: {
    profile: { id: string; full_name: string; role: string };
    overrideAsId?: string;
    overrideName?: string;
}) {
    const supabase = createClient();

    const [facultySetting, setFacultySetting] = useState<{ id: string; shift_hours: number[]; max_load_hrs: number } | null>(null);
    const [allSlots, setAllSlots] = useState<TimetableSlot[]>([]);
    const [activeDays, setActiveDays] = useState<string[]>(DAYS);
    const [activeHours, setActiveHours] = useState<number[]>(ALL_SLOTS);
    const [todayDay, setTodayDay] = useState("Mon");
    const [isWeekend, setIsWeekend] = useState(false);
    const [activeTab, setActiveTab] = useState<"today" | "week">("today");
    const [institutionId, setInstitutionId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Substitute
    const [selectedSlot, setSelectedSlot] = useState<TimetableSlot | null>(null);
    const [isAbsentModalOpen, setIsAbsentModalOpen] = useState(false);
    const [isSearchingSub, setIsSearchingSub] = useState(false);
    const [substitutes, setSubstitutes] = useState<SubstituteCandidate[]>([]);
    const [sendingRequestTo, setSendingRequestTo] = useState<string | null>(null);
    const [sentRequests, setSentRequests] = useState<Set<string>>(new Set());

    // Notifications
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [inboundRequests, setInboundRequests] = useState<SubRequest[]>([]);
    const [respondingTo, setRespondingTo] = useState<string | null>(null);

    // Generation versions
    const [generations, setGenerations] = useState<GenerationRecord[]>([]);
    const [selectedGenId, setSelectedGenId] = useState<string>("");

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const jsDay = new Date().getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
            const jsIsWeekend = jsDay === 0 || jsDay === 6;
            const resolvedDay = jsIsWeekend ? "Mon" : (DAYS[jsDay - 1] ?? "Mon");
            setTodayDay(resolvedDay);
            setIsWeekend(jsIsWeekend);

            const { data: prof } = await supabase.from("profiles").select("institution_id").eq("id", profile.id).single();
            if (!prof?.institution_id) return;
            setInstitutionId(prof.institution_id);

            // Derive days & operating hours dynamically from institutions
            const { data: inst } = await supabase
                .from("institutions")
                .select("days_active, time_slots")
                .eq("id", prof.institution_id)
                .maybeSingle();
            const instDays: string[] = Array.isArray(inst?.days_active) && inst.days_active.length > 0
                ? inst.days_active
                : DAYS;
            const instHours: number[] = Array.isArray(inst?.time_slots) && inst.time_slots.length > 0
                ? [...inst.time_slots].map(Number).filter(Number.isFinite).sort((a, b) => a - b)
                : ALL_SLOTS;
            setActiveDays(instDays);
            setActiveHours(instHours);

            const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
            const todayLabel = weekdayNames[jsDay] ?? "Mon";
            const dayActive = instDays.includes(todayLabel);
            setIsWeekend(!dayActive);
            setTodayDay(dayActive ? todayLabel : (instDays[0] ?? "Mon"));

            // If admin is simulating a specific faculty, fetch by faculty_settings.id directly
            let fac: { id: string; shift_hours: number[]; max_load_hrs: number } | null = null;
            if (overrideAsId) {
                const { data: facById } = await supabase
                    .from("faculty_settings")
                    .select("id, shift_hours, max_load_hrs")
                    .eq("id", overrideAsId)
                    .eq("institution_id", prof.institution_id)
                    .single();
                fac = facById ?? null;
            } else {
                const { data: facByProfile } = await supabase
                    .from("faculty_settings")
                    .select("id, shift_hours, max_load_hrs")
                    .eq("profile_id", profile.id)
                    .eq("institution_id", prof.institution_id)
                    .eq("is_archived", false)
                    .maybeSingle();
                fac = facByProfile ?? null;
            }
            setFacultySetting(fac ?? null);

            // Fetch all generation versions + colleague directory (safe RPC for names)
            const [gensRes, colleaguesRes] = await Promise.all([
                supabase
                    .from("generated_timetables")
                    .select("id, created_at, status, is_active")
                    .eq("institution_id", prof.institution_id)
                    .in("status", ["success", "success_with_overflow"])
                    .order("created_at", { ascending: false })
                    .limit(10),
                supabase.rpc("get_institution_colleagues"),
            ]);
            const gens = gensRes.data ?? [];
            setGenerations(gens);

            const colleagueMap = new Map<string, { id: string; full_name: string | null; role: string }>();
            ((colleaguesRes.data ?? []) as Array<{ id: string; full_name: string | null; role: string }>).forEach((c) => {
                colleagueMap.set(c.id, c);
            });

            const activeGen = gens.find((g: { is_active?: boolean; id: string }) => g.is_active) ?? gens[0];
            if (activeGen && fac?.id) {
                setSelectedGenId(activeGen.id);
                const displayName = overrideName ?? profile.full_name ?? undefined;
                await loadSlots(activeGen.id, fac.id, displayName, prof.institution_id);
            }

            // Inbound substitute requests (scoped to institution + current user)
            const { data: inbound } = await supabase
                .from("substitute_requests")
                .select("id, requester_id, subject_code, room, day, time_slot, status, created_at")
                .eq("institution_id", prof.institution_id)
                .eq("substitute_id", profile.id)
                .eq("status", "pending")
                .order("created_at", { ascending: false });
            setInboundRequests(
                (inbound ?? []).map((row) => ({
                    id: row.id,
                    subject_code: row.subject_code,
                    room: row.room,
                    day: row.day,
                    time_slot: Number(row.time_slot),
                    status: row.status,
                    created_at: row.created_at,
                    requester: {
                        full_name: colleagueMap.get(row.requester_id)?.full_name ?? "A colleague",
                    },
                }))
            );

            // Notifications
            const { data: notifs } = await supabase.from("notifications").select("*").eq("recipient_id", profile.id).order("created_at", { ascending: false }).limit(10);
            setNotifications(notifs ?? []);
        } finally {
            setIsLoading(false);
        }
    }, [supabase, profile.id, profile.full_name, overrideAsId, overrideName]);

    const loadSlots = async (genId: string, facId: string, facName?: string, instId?: string) => {
        const scopedInstId = instId ?? institutionId;
        let query = supabase.from("generated_timetables").select("matrix_data").eq("id", genId);
        if (scopedInstId) query = query.eq("institution_id", scopedInstId);
        const { data } = await query.single();
        const allExtracted = extractSlots(data?.matrix_data);

        // The solver stores faculty_id as the payload shortcode (e.g. "F001"),
        // NOT the DB UUID. Match by UUID first; if nothing found, fall back to
        // matching by faculty_name (which is set from the preset's f.name field).
        let slots = allExtracted.filter(s => s.faculty_id === facId);
        if (slots.length === 0 && facName) {
            slots = allExtracted.filter(
                s => (s.faculty_name ?? "").toLowerCase().trim() === facName.toLowerCase().trim()
            );
        }
        setAllSlots(slots);
    };

    const handleGenChange = async (genId: string) => {
        setSelectedGenId(genId);
        if (facultySetting?.id) await loadSlots(genId, facultySetting.id, overrideName ?? profile.full_name);
    };

    useEffect(() => {
        const timer = setTimeout(() => { void fetchData(); }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    useEffect(() => {
        if (overrideAsId) return;
        const channel = supabase.channel(`notifs:${profile.id}`)
            .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${profile.id}` }, payload => {
                const incoming = payload.new as Notification;
                setNotifications(prev => (prev.some(n => n.id === incoming.id) ? prev : [incoming, ...prev]));
            }).subscribe();
        return () => { void supabase.removeChannel(channel); };
    }, [profile.id, overrideAsId, supabase]);

    const todaySlots = allSlots.filter(s => s.day === todayDay).sort((a, b) => a.time_slot - b.time_slot);

    const findSubstitutes = async () => {
        if (!selectedSlot || !institutionId) return;
        setIsSearchingSub(true);
        try {
            const targetHour = Number(selectedSlot.time_slot);
            const targetDay = selectedSlot.day;

            // Fetch active faculty, colleague names (safe RPC), and active timetable in parallel
            const [allFacRes, colleaguesRes, activeTTRes] = await Promise.all([
                supabase
                    .from("faculty_settings")
                    .select("id, name, profile_id, shift_hours, max_load_hrs, blocked_slots")
                    .eq("institution_id", institutionId)
                    .eq("is_archived", false)
                    .neq("id", facultySetting?.id ?? ""),
                supabase.rpc("get_institution_colleagues"),
                supabase
                    .from("generated_timetables")
                    .select("matrix_data")
                    .eq("institution_id", institutionId)
                    .eq("is_active", true)
                    .maybeSingle(),
            ]);

            if (allFacRes.error) throw allFacRes.error;

            const colleagueMap = new Map<string, { id: string; full_name: string | null; role: string }>();
            ((colleaguesRes.data ?? []) as Array<{ id: string; full_name: string | null; role: string }>).forEach((c) => {
                colleagueMap.set(c.id, c);
            });

            const activeSlots = extractSlots(activeTTRes.data?.matrix_data);
            const busyKeys = new Set<string>();
            const loadByFac = new Map<string, number>();

            for (const s of activeSlots) {
                const fidKey = s.faculty_id;
                const nameKey = (s.faculty_name ?? "").toLowerCase().trim();
                if (fidKey) loadByFac.set(fidKey, (loadByFac.get(fidKey) ?? 0) + 1);
                if (s.day === targetDay && Number(s.time_slot) === targetHour) {
                    if (fidKey) busyKeys.add(`id:${fidKey}`);
                    if (nameKey) busyKeys.add(`name:${nameKey}`);
                }
            }

            type SubCandidateRow = {
                id: string;
                name?: string | null;
                profile_id?: string | null;
                shift_hours?: number[] | null;
                max_load_hrs?: number | null;
                blocked_slots?: Array<{ day?: string; time?: number; slot?: number }> | null;
            };

            const candidates = ((allFacRes.data ?? []) as SubCandidateRow[])
                .filter((f) => {
                    const hours: number[] = f.shift_hours ?? [];
                    if (!hours.includes(targetHour)) return false;

                    // Exclude blocked slots
                    const blocked = Array.isArray(f.blocked_slots) ? f.blocked_slots : [];
                    const isBlocked = blocked.some(
                        (b) => b && b.day === targetDay && Number(b.time ?? b.slot) === targetHour
                    );
                    if (isBlocked) return false;

                    // Exclude anyone already teaching at targetDay/targetHour
                    const prof = f.profile_id ? colleagueMap.get(f.profile_id) : undefined;
                    const displayName = (prof?.role === "faculty" && prof?.full_name)
                        ? prof.full_name
                        : (f.name ?? "");
                    if (busyKeys.has(`id:${f.id}`) || (displayName && busyKeys.has(`name:${displayName.toLowerCase().trim()}`))) {
                        return false;
                    }

                    // Exclude anyone already at or above max weekly load
                    const currentLoad = loadByFac.get(f.id) ?? 0;
                    const maxLoad = f.max_load_hrs ?? 0;
                    if (maxLoad > 0 && currentLoad >= maxLoad) return false;

                    return true;
                })
                .map((f) => {
                    const prof = f.profile_id ? colleagueMap.get(f.profile_id) : undefined;
                    const currentLoad = loadByFac.get(f.id) ?? 0;
                    return {
                        faculty_id: f.id,
                        name: (prof?.role === "faculty" && prof?.full_name)
                            ? prof.full_name
                            : (f.name ?? "Unknown Faculty"),
                        email: "",
                        profile_id: f.profile_id ?? null,
                        current_load: currentLoad,
                        status: `Free & on shift (${currentLoad}/${f.max_load_hrs ?? 0}h)`,
                    };
                });

            if (candidates.length === 0) {
                toast.info("No substitutes available", {
                    description: `No free faculty on shift (and under weekly cap) during ${targetDay} at ${formatTime(targetHour)}.`
                });
            }
            setSubstitutes(candidates);
        } catch (err: unknown) {
            toast.error("Could not load substitutes: " + (err instanceof Error ? err.message : "Unknown error"));
        } finally {
            setIsSearchingSub(false);
        }
    };

    const sendRequest = async (candidate: SubstituteCandidate) => {
        if (!selectedSlot || !institutionId) return;
        setSendingRequestTo(candidate.faculty_id);
        const senderName = overrideName ?? profile.full_name ?? "A colleague";
        try {
            const { data: reqRecord, error: reqErr } = await supabase.from("substitute_requests").insert({
                institution_id: institutionId,
                requester_id: profile.id,
                substitute_id: candidate.profile_id ?? null,
                substitute_faculty_id: candidate.faculty_id,
                subject_code: selectedSlot.subject, room: selectedSlot.room, day: selectedSlot.day,
                time_slot: Number(selectedSlot.time_slot), status: "pending",
            }).select().single();
            if (reqErr) throw reqErr;

            // In-app notification — only if substitute has a real auth profile
            if (candidate.profile_id) {
                const { error: nErr } = await supabase.from("notifications").insert({
                    recipient_id: candidate.profile_id, sender_id: profile.id, type: "substitute_request",
                    message: `${senderName} is requesting you to substitute for "${selectedSlot.subject}" on ${selectedSlot.day} at ${formatTime(selectedSlot.time_slot)}.`,
                    metadata: { request_id: reqRecord.id, subject_code: selectedSlot.subject, room: selectedSlot.room, day: selectedSlot.day, time_slot: Number(selectedSlot.time_slot) }, is_read: false,
                });
                if (nErr) {
                    toast.warning(`Request saved, but in-app notification failed: ${nErr.message}`);
                }

                // Email notification to the substitute candidate (server resolves verified email)
                const emailRes = await fetch("/api/email", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        recipientProfileId: candidate.profile_id,
                        subject: `Substitute Request — ${selectedSlot.subject} (${selectedSlot.day})`,
                        type: "substitute_request",
                        payload: {
                            requesterName: senderName,
                            subject: selectedSlot.subject,
                            day: selectedSlot.day,
                            timeSlot: formatTime(selectedSlot.time_slot),
                            room: selectedSlot.room ?? "TBD",
                            division: (selectedSlot.division ?? selectedSlot.target_groups?.join(", ") ?? ""),
                        },
                    }),
                });
                if (!emailRes.ok) {
                    toast.warning("Request saved, but email notification could not be sent.");
                }
            } else {
                toast.info(`Note: ${candidate.name} has no app account — in-app and email notifications skipped.`, { duration: 3000 });
            }

            setSentRequests(prev => new Set([...prev, candidate.faculty_id]));
            toast.success(`Request sent to ${candidate.name}`);
        } catch (err: unknown) { toast.error("Failed to send request: " + (err instanceof Error ? err.message : "Unknown error")); }
        finally { setSendingRequestTo(null); }
    };

    const respondToRequest = async (requestId: string, accept: boolean) => {
        setRespondingTo(requestId);
        try {
            const { data: updatedReq, error: updErr } = await supabase
                .from("substitute_requests")
                .update({ status: accept ? "accepted" : "declined" })
                .eq("id", requestId)
                .eq("substitute_id", profile.id)
                .eq("status", "pending")
                .select("id, requester_id, institution_id, subject_code, room, day, time_slot")
                .single();

            if (updErr || !updatedReq) {
                throw new Error(updErr?.message ?? "Request is no longer pending or unavailable.");
            }

            const req = inboundRequests.find(r => r.id === requestId);
            if (updatedReq.requester_id) {
                // In-app notification
                const { error: nErr } = await supabase.from("notifications").insert({
                    recipient_id: updatedReq.requester_id, sender_id: profile.id,
                    type: accept ? "substitute_accepted" : "substitute_declined",
                    message: `${profile.full_name} has ${accept ? "accepted" : "declined"} your substitution request for "${updatedReq.subject_code}" on ${updatedReq.day} at ${formatTime(Number(updatedReq.time_slot))}.`,
                    metadata: { request_id: requestId }, is_read: false,
                });
                if (nErr) {
                    toast.warning(`Response saved, but notification failed: ${nErr.message}`);
                }

                // Email notification to requester (server resolves verified email)
                const emailRes = await fetch("/api/email", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        recipientProfileId: updatedReq.requester_id,
                        subject: `Substitute ${accept ? "Accepted" : "Declined"} — ${updatedReq.subject_code} (${updatedReq.day})`,
                        type: accept ? "substitute_accepted" : "substitute_declined",
                        payload: {
                            substituteName: profile.full_name ?? "Your substitute",
                            subject: updatedReq.subject_code,
                            day: updatedReq.day,
                            timeSlot: formatTime(Number(updatedReq.time_slot)),
                            room: updatedReq.room ?? "TBD",
                        },
                    }),
                });
                if (!emailRes.ok) {
                    toast.warning("Response saved, but email notification could not be sent.");
                }
            }

            // Insert substitution overlay row on accept with full relational fields
            if (accept && institutionId) {
                const [{ data: origFac }, { data: activeTT }] = await Promise.all([
                    supabase
                        .from("faculty_settings")
                        .select("id")
                        .eq("institution_id", institutionId)
                        .eq("profile_id", updatedReq.requester_id)
                        .maybeSingle(),
                    supabase
                        .from("generated_timetables")
                        .select("id, matrix_data")
                        .eq("institution_id", institutionId)
                        .eq("is_active", true)
                        .maybeSingle(),
                ]);

                const ttSlots = extractSlots(activeTT?.matrix_data);
                const matchedSlot = ttSlots.find(
                    (s) =>
                        s.day === updatedReq.day &&
                        Number(s.time_slot) === Number(updatedReq.time_slot) &&
                        s.subject === updatedReq.subject_code
                );
                const resolvedDivision = matchedSlot?.division
                    ?? (matchedSlot?.target_groups?.length ? matchedSlot.target_groups.join(", ") : null);

                const { error: subErr } = await supabase.from("substitutions").insert({
                    institution_id: institutionId,
                    timetable_id: activeTT?.id ?? null,
                    day: updatedReq.day,
                    time_slot: Number(updatedReq.time_slot),
                    room: updatedReq.room ?? "",
                    subject_code: updatedReq.subject_code,
                    division: resolvedDivision,
                    original_faculty_id: origFac?.id ?? null,
                    original_faculty_name: req?.requester?.full_name ?? "",
                    substitute_faculty_id: facultySetting?.id ?? null,
                    substitute_faculty_name: profile.full_name ?? "",
                    substitute_request_id: requestId,
                    status: "active",
                });
                if (subErr) throw new Error(`Substitution overlay failed: ${subErr.message}`);
            }

            setInboundRequests(prev => prev.filter(r => r.id !== requestId));
            toast.success(accept ? "Request accepted" : "Request declined");
        } catch (err: unknown) { toast.error("Response failed: " + (err instanceof Error ? err.message : "Unknown error")); }
        finally { setRespondingTo(null); }
    };

    const markAllRead = async () => {
        await supabase.from("notifications").update({ is_read: true }).eq("recipient_id", profile.id).eq("is_read", false);
        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
    };

    if (isLoading) return (
        <div className="h-[50vh] flex items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-7 h-7 animate-spin text-blue-500" />
            <span className="text-sm">Loading your schedule...</span>
        </div>
    );

    const unreadCount = notifications.filter(n => !n.is_read).length;
    const shiftStart = facultySetting?.shift_hours?.[0] ?? 8;
    const shiftEnd = (facultySetting?.shift_hours?.[(facultySetting.shift_hours.length ?? 1) - 1] ?? 16) + 1;

    // Full week slot map
    const weekMap: Record<string, Record<number, TimetableSlot>> = {};
    activeDays.forEach(d => { weekMap[d] = {}; });
    allSlots.forEach(s => { if (weekMap[s.day]) weekMap[s.day][s.time_slot] = s; });

    return (
        <div className="space-y-6 max-w-5xl mx-auto animate-in fade-in duration-500">
            {/* Profile hero */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-6 bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden">
                <div className="absolute right-0 top-0 w-64 h-64 bg-blue-500/10 blur-[80px] rounded-full pointer-events-none" />
                <div className="flex items-center gap-5 relative z-10">
                    <Avatar className="w-20 h-20 border-4 border-white dark:border-slate-950 shadow-md">
                        <AvatarFallback className="bg-gradient-to-tr from-blue-600 to-indigo-600 text-white text-2xl font-bold">
                            {getInitials(overrideName ?? profile.full_name ?? "FA")}
                        </AvatarFallback>
                    </Avatar>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50">{overrideName ?? profile.full_name}</h1>
                        <p className="text-slate-500 dark:text-slate-400 capitalize">
                            {overrideAsId ? (
                                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                                    <span>🎭</span> Admin Preview Mode
                                </span>
                            ) : profile.role}
                        </p>
                        <div className="flex items-center gap-3 mt-2 flex-wrap">
                            <Badge variant="secondary" className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                <Clock className="w-3 h-3 mr-1" />
                                Shift: {formatTime(shiftStart)} – {formatTime(shiftEnd)}
                            </Badge>
                            <Badge variant="outline" className="text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900">
                                {facultySetting?.max_load_hrs ?? "—"} hrs/wk max
                            </Badge>
                            <Badge variant="outline" className="text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900">
                                {allSlots.length} slots assigned
                            </Badge>
                        </div>
                    </div>
                </div>
                <div className="flex items-center gap-2 relative z-10 flex-wrap">
                    <Button variant="ghost" size="sm" className="text-slate-500 hover:text-slate-900" onClick={fetchData}>
                        <RefreshCw className="w-4 h-4 mr-1.5" /> Refresh
                    </Button>
                </div>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
                {/* Schedule column */}
                <div className="md:col-span-2 space-y-4">
                    <Tabs value={activeTab} onValueChange={v => setActiveTab(v as "today" | "week")}>
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                                <Calendar className="w-5 h-5 text-blue-500" /> Schedule
                            </h2>
                            <TabsList className="h-8">
                                <TabsTrigger value="today" className="text-xs h-7 px-3">Today ({todayDay})</TabsTrigger>
                                <TabsTrigger value="week" className="text-xs h-7 px-3">Full Week</TabsTrigger>
                            </TabsList>
                        </div>

                        {/* Today tab */}
                        <TabsContent value="today" className="mt-4">
                            {isWeekend && (
                                <div className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 mb-3 flex items-center gap-2">
                                    <span>Weekend — showing Monday schedule</span>
                                </div>
                            )}
                            {todaySlots.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-16 text-center text-slate-400 bg-white dark:bg-slate-950 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                                    <BookOpen className="w-10 h-10 mb-3 text-slate-300" />
                                    <p className="font-medium text-slate-500">No classes today</p>
                                    <p className="text-sm mt-1">Generate a timetable or switch to Full Week view.</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {todaySlots.map((slot, idx) => (
                                        <motion.div key={`${slot.workload_id}-${slot.time_slot}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.06 }}>
                                            <Card className="border-slate-200/60 dark:border-slate-800/60 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
                                                <div className={`absolute left-0 top-0 bottom-0 w-1 ${slotColor(slot)}`} />
                                                <CardContent className="p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                                    <div className="flex gap-6 items-center w-full sm:w-auto">
                                                        <div className="text-center w-24 shrink-0">
                                                            <p className="text-sm font-bold text-slate-900 dark:text-slate-50">{formatTime(slot.time_slot)}</p>
                                                            <p className="text-xs text-slate-400 mt-0.5">1 hr block</p>
                                                        </div>
                                                        <div className="flex-1 border-l border-slate-100 dark:border-slate-800 pl-6 space-y-1 py-1">
                                                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                                                                <Badge variant="outline" className={`text-[10px] px-1.5 ${slotBadgeClass(slot)}`}>
                                                                    {slot.is_online ? "ONLINE" : slot.type.toUpperCase()}
                                                                </Badge>
                                                                {slot.target_groups.map(tg => (
                                                                    <span key={tg} className="text-[10px] font-semibold text-slate-500">{tg}</span>
                                                                ))}
                                                            </div>
                                                            <h3 className="font-bold text-lg text-slate-900 dark:text-slate-50">{slot.subject}</h3>
                                                            <div className="text-sm text-slate-500 flex items-center gap-1.5 pt-0.5">
                                                                {slot.is_online ? <Wifi className="w-3.5 h-3.5" /> : <MapPin className="w-3.5 h-3.5" />}
                                                                {slot.room}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <Button variant="ghost" className="text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50" onClick={() => { setSelectedSlot(slot); setIsAbsentModalOpen(true); setSubstitutes([]); setSentRequests(new Set()); }}>
                                                        <UserX className="w-4 h-4 mr-2" /> Mark Absent
                                                    </Button>
                                                </CardContent>
                                            </Card>
                                        </motion.div>
                                    ))}
                                </div>
                            )}
                        </TabsContent>

                        {/* Full week tab */}
                        <TabsContent value="week" className="mt-4">
                            {allSlots.length === 0 ? (
                                <div className="text-center py-12 text-slate-400 bg-white dark:bg-slate-950 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                                    <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-30" />
                                    <p className="font-medium">No schedule available for this generation</p>
                                </div>
                            ) : (
                                <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                                    <table className="w-full text-xs border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-100 dark:border-slate-800">
                                                <th className="w-20 py-3 px-4 text-left text-slate-400 font-medium">Time</th>
                                                {activeDays.map(d => (
                                                    <th key={d} className={`py-3 px-2 text-center font-semibold ${d === todayDay ? "text-blue-600 dark:text-blue-400" : "text-slate-600 dark:text-slate-400"}`}>
                                                        {d}{d === todayDay && <span className="ml-1 text-[9px] bg-blue-100 dark:bg-blue-900/30 text-blue-600 px-1 rounded">Today</span>}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {activeHours.map(slot => (
                                                <tr key={slot} className="border-t border-slate-100 dark:border-slate-800/50">
                                                    <td className="py-1.5 px-4 text-slate-400 font-mono text-[10px]">{formatTime(slot)}</td>
                                                    {activeDays.map(day => {
                                                        const s = weekMap[day]?.[slot];
                                                        return (
                                                            <td key={day} className="px-1 py-1 h-14">
                                                                {s ? (
                                                                    <div className={`h-full rounded-lg p-1.5 flex flex-col justify-between cursor-pointer hover:opacity-90 transition-opacity ${
                                                                        s.is_online ? "bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-200 dark:border-indigo-800"
                                                                        : s.type === "Lab" || s.type === "Practical" ? "bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800"
                                                                        : "bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800"
                                                                    }`} onClick={() => { setSelectedSlot(s); setIsAbsentModalOpen(true); setSubstitutes([]); setSentRequests(new Set()); }}>
                                                                        <p className="font-bold text-[10px] text-slate-800 dark:text-slate-100 truncate leading-tight">{s.subject}</p>
                                                                        <span className="text-[9px] text-slate-500 truncate">{s.room}</span>
                                                                    </div>
                                                                ) : (
                                                                    <div className="h-full rounded-lg bg-slate-50 dark:bg-slate-900/20 border border-dashed border-slate-100 dark:border-slate-800/30" />
                                                                )}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </TabsContent>
                    </Tabs>
                </div>

                {/* Right column — requests + notifications */}
                <div className="space-y-4">
                    <Card className="border-slate-200/60 dark:border-slate-800/60 shadow-sm">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 text-orange-500" />
                                Pending Requests
                                {inboundRequests.length > 0 && <Badge className="ml-auto text-xs bg-orange-500 text-white">{inboundRequests.length}</Badge>}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            {inboundRequests.length === 0 ? (
                                <p className="text-xs text-slate-400 text-center py-4">No pending substitute requests.</p>
                            ) : inboundRequests.map(req => (
                                <div key={req.id} className="p-3 rounded-lg border border-orange-200 dark:border-orange-900/50 bg-orange-50/50 dark:bg-orange-500/5 text-sm">
                                    <p className="font-medium text-slate-900 dark:text-slate-50 mb-0.5">{req.subject_code}</p>
                                    <p className="text-slate-500 text-xs mb-1">{req.requester?.full_name ?? "A colleague"} · {req.day} {formatTime(req.time_slot)} · {req.room}</p>
                                    <div className="flex gap-2 mt-2">
                                        <Button size="sm" className="h-7 text-xs flex-1 bg-emerald-600 hover:bg-emerald-700 text-white" disabled={respondingTo === req.id} onClick={() => respondToRequest(req.id, true)}>
                                            {respondingTo === req.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ThumbsUp className="w-3 h-3 mr-1" />} Accept
                                        </Button>
                                        <Button size="sm" variant="outline" className="h-7 text-xs flex-1 text-red-600 border-red-200 hover:bg-red-50" disabled={respondingTo === req.id} onClick={() => respondToRequest(req.id, false)}>
                                            <ThumbsDown className="w-3 h-3 mr-1" /> Decline
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200/60 dark:border-slate-800/60 shadow-sm">
                        <CardHeader className="pb-3">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-base flex items-center gap-2">
                                    <Bell className="w-4 h-4 text-blue-500" /> Notifications
                                    {unreadCount > 0 && <Badge className="text-xs bg-blue-600 text-white">{unreadCount}</Badge>}
                                </CardTitle>
                                {unreadCount > 0 && <Button variant="ghost" size="sm" className="h-6 text-xs text-slate-400 hover:text-slate-700" onClick={markAllRead}>Mark all read</Button>}
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-2 max-h-72 overflow-y-auto custom-scrollbar">
                            {notifications.length === 0 ? (
                                <p className="text-xs text-slate-400 text-center py-4">No notifications yet.</p>
                            ) : notifications.map(n => (
                                <div key={n.id} className={`p-2.5 rounded-lg text-xs transition-colors ${n.is_read ? "bg-transparent text-slate-500" : "bg-blue-50 dark:bg-blue-500/10 text-slate-700 dark:text-slate-300 border border-blue-100 dark:border-blue-500/20"}`}>
                                    <div className="flex items-start gap-2">
                                        <div className={`w-1.5 h-1.5 rounded-full mt-1 shrink-0 ${n.is_read ? "bg-slate-300" : "bg-blue-500"}`} />
                                        <p className="leading-relaxed">{n.message}</p>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-1 pl-3.5">{new Date(n.created_at).toLocaleString()}</p>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Substitute modal */}
            <Dialog open={isAbsentModalOpen} onOpenChange={o => { if (!o) setIsAbsentModalOpen(false); }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2"><UserX className="w-5 h-5 text-red-500" />Mark Absent & Find Substitute</DialogTitle>
                        <DialogDescription>{selectedSlot && `Marking absent for "${selectedSlot.subject}" — ${selectedSlot.day} at ${formatTime(selectedSlot.time_slot)}.`}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-2">
                        {substitutes.length === 0 ? (
                            <div className="flex justify-center py-4">
                                <Button onClick={findSubstitutes} disabled={isSearchingSub} className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white shadow-md">
                                    {isSearchingSub ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Searching available faculty...</> : <><Search className="w-4 h-4 mr-2" />Search Available Substitutes</>}
                                </Button>
                            </div>
                        ) : (
                            <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{substitutes.length} faculty on shift</p>
                                <AnimatePresence>
                                    {substitutes.map((sub, i) => {
                                        const alreadySent = sentRequests.has(sub.faculty_id);
                                        const isSending = sendingRequestTo === sub.faculty_id;
                                        return (
                                            <motion.div key={sub.faculty_id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }} className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
                                                <div className="flex items-center gap-3">
                                                    <Avatar className="w-9 h-9 border border-slate-200 dark:border-slate-700">
                                                        <AvatarFallback className="text-xs bg-gradient-to-tr from-teal-500 to-blue-500 text-white">{getInitials(sub.name)}</AvatarFallback>
                                                    </Avatar>
                                                    <div>
                                                        <p className="font-semibold text-sm text-slate-900 dark:text-slate-50">{sub.name}</p>
                                                        <p className="text-[10px] text-slate-400">{sub.status}</p>
                                                    </div>
                                                </div>
                                                <Button size="sm" disabled={alreadySent || isSending} onClick={() => sendRequest(sub)} className={`text-xs ${alreadySent ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 border border-emerald-200" : "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"}`} variant={alreadySent ? "outline" : "default"}>
                                                    {isSending ? <Loader2 className="w-3 h-3 animate-spin" /> : alreadySent ? <><CheckCircle2 className="w-3 h-3 mr-1" />Sent</> : <><Send className="w-3 h-3 mr-1" />Request</>}
                                                </Button>
                                            </motion.div>
                                        );
                                    })}
                                </AnimatePresence>
                            </div>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}


// ══════════════════════════════════════════════════════════════════════════
// ── Main: Role-Gated Entry Point ───────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════
export default function FacultyPage() {
    const supabase = createClient();
    const router = useRouter();
    const [profile, setProfile] = useState<{ id: string; full_name: string; role: string } | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Admin demo: selected faculty to simulate
    const [previewFaculty, setPreviewFaculty] = useState<{ id: string; name: string } | null>(null);
    const [allFacultyList, setAllFacultyList] = useState<{ id: string; name: string }[]>([]);

    useEffect(() => {
        supabase.auth.getUser().then(({ data: { user } }) => {
            if (!user) { setIsLoading(false); return; }
            supabase.from("profiles").select("id, full_name, role, institution_id").eq("id", user.id).single().then(async ({ data }) => {
                if (data?.role === "student") {
                    router.replace("/dashboard/student");
                    setIsLoading(false);
                    return;
                }
                setProfile(data ?? null);
                // If admin, pre-load faculty list for the simulate dropdown
                if (data?.role === "admin" && data?.institution_id) {
                    const { data: facList } = await supabase
                        .from("faculty_settings")
                        .select("id, name")
                        .eq("institution_id", data.institution_id)
                        .eq("is_archived", false)
                        .order("name");
                    setAllFacultyList((facList ?? []).map((f: { id: string; name?: string | null }) => ({ id: f.id, name: f.name ?? "Unnamed" })));
                }
                setIsLoading(false);
            });
        });
    }, [supabase, router]);

    if (isLoading) return (
        <div className="h-[60vh] flex items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-violet-500" />
        </div>
    );

    if (!profile) return <div className="text-center py-20 text-slate-400">Not authenticated.</div>;

    if (profile.role === "student") {
        return <div className="text-center py-20 text-slate-400">Redirecting to your schedule...</div>;
    }

    // Faculty users → their own portal
    if (profile.role !== "admin") {
        return <FacultyPersonalPortal profile={profile} />;
    }

    // Admin view: directory + optional "Simulate as Faculty" portal
    return (
        <div className="space-y-8">
            <AdminFacultyDirectory />

            {/* ── Admin Demo Panel ── */}
            <div className="rounded-2xl border-2 border-dashed border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/20 p-5">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
                    <div>
                        <h2 className="text-base font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
                            <span>🎭</span> Simulate as Faculty — Demo Mode
                        </h2>
                        <p className="text-xs text-amber-700/70 dark:text-amber-400/70 mt-0.5">
                            Select any faculty below to preview their personal portal and test the Mark Absent → Find Substitute → Send Email flow.
                        </p>
                    </div>
                    {previewFaculty && (
                        <button
                            onClick={() => setPreviewFaculty(null)}
                            className="text-xs text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700 rounded-lg px-3 py-1.5 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
                        >
                            ✕ Exit Preview
                        </button>
                    )}
                </div>

                {allFacultyList.length === 0 ? (
                    <p className="text-sm text-amber-600 dark:text-amber-400">No faculty found — seed the database first using a demo preset on the Overview page.</p>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {allFacultyList.map(f => (
                            <button
                                key={f.id}
                                onClick={() => setPreviewFaculty(f)}
                                className={`text-sm px-4 py-2 rounded-xl border transition-all font-medium ${
                                    previewFaculty?.id === f.id
                                        ? "bg-amber-500 dark:bg-amber-600 text-white border-amber-500 shadow-md scale-105"
                                        : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-400"
                                }`}
                            >
                                {f.name}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* Inline faculty portal for the selected preview faculty */}
            {previewFaculty && (
                <div className="rounded-2xl border-2 border-amber-400 dark:border-amber-600 overflow-hidden">
                    <div className="bg-amber-500 dark:bg-amber-700 text-white text-xs font-bold px-4 py-2 flex items-center gap-2">
                        <span>🎭</span>
                        <span>ADMIN PREVIEW — Viewing portal as: {previewFaculty.name}</span>
                        <span className="ml-auto opacity-70">All substitution requests and emails will fire for real</span>
                    </div>
                    <div className="p-4 bg-white dark:bg-slate-950">
                        <FacultyPersonalPortal
                            key={previewFaculty.id}
                            profile={profile}
                            overrideAsId={previewFaculty.id}
                            overrideName={previewFaculty.name}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
