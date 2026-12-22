"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Database, Building, Users, BookOpen, Loader2, Archive, RotateCcw, AlertTriangle, CheckCircle2, AlertCircle } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createClient } from "@/utils/supabase/client";
import RoomGrid from "./_components/RoomGrid";
import FacultyGrid from "./_components/FacultyGrid";
import WorkloadGrid from "./_components/WorkloadGrid";

export interface Room {
    id: string;
    name: string;
    type: string;
    capacity: number;
    tags: string[];
    institution_id: string;
    is_archived?: boolean;
}

export interface Faculty {
    id: string;
    profile_id: string;
    max_load_hrs: number;
    max_continuous_hrs: number;
    shift_hours: number[];
    blocked_slots: { day: string; time: number }[];
    class_teacher_for: string | null;
    full_name?: string;
    is_archived?: boolean;
}

export interface Workload {
    id: string;
    faculty_id: string;
    subject_code: string;
    type: string;
    target_groups: string[];
    weekly_hours: number;
    consecutive_hours: number;
    required_tags: string[];
    is_online: boolean;
    faculty_name?: string;
}

export default function ManagePage() {
    const [activeTab, setActiveTab] = useState("rooms");
    const [rooms, setRooms] = useState<Room[]>([]);
    const [faculty, setFaculty] = useState<Faculty[]>([]);
    const [workloads, setWorkloads] = useState<Workload[]>([]);
    const [assignedLoadMap, setAssignedLoadMap] = useState<Record<string, number>>({});
    const [isLoading, setIsLoading] = useState(true);
    const [restoringId, setRestoringId] = useState<string | null>(null);
    const [institutionId, setInstitutionId] = useState<string | null>(null);
    const [supabase] = useState(() => createClient());

    const fetchAll = useCallback(async () => {
        setIsLoading(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data: profile } = await supabase
                .from("profiles")
                .select("institution_id")
                .eq("id", user.id)
                .single();

            if (!profile?.institution_id) return;
            const instId = profile.institution_id;
            setInstitutionId(instId);

            const [roomsRes, facultyRes, workloadsRes, colleaguesRes] = await Promise.all([
                supabase.from("rooms").select("*").eq("institution_id", instId).order("name"),
                supabase
                    .from("faculty_settings")
                    .select("*, name")
                    .eq("institution_id", instId)
                    .order("created_at"),
                supabase
                    .from("workloads")
                    .select("*, faculty_settings(name, profile_id)")
                    .eq("institution_id", instId)
                    .order("subject_code"),
                supabase.rpc("get_institution_colleagues"),
            ]);

            const colleagueMap = new Map<string, { id: string; full_name: string | null; role: string }>();
            ((colleaguesRes.data ?? []) as Array<{ id: string; full_name: string | null; role: string }>).forEach((c) => {
                colleagueMap.set(c.id, c);
            });

            setRooms(roomsRes.data || []);
            setFaculty(
                (facultyRes.data || []).map((f: Faculty & { name?: string | null }) => {
                    const prof = f.profile_id ? colleagueMap.get(f.profile_id) : undefined;
                    return {
                        ...f,
                        full_name: (prof?.role === "faculty" && prof?.full_name)
                            ? prof.full_name
                            : (f.name ?? "Unknown"),
                    };
                })
            );
            setWorkloads(
                (workloadsRes.data || []).map((w: Workload & { faculty_settings?: { name?: string | null; profile_id?: string | null } | null }) => {
                    const prof = w.faculty_settings?.profile_id ? colleagueMap.get(w.faculty_settings.profile_id) : undefined;
                    return {
                        ...w,
                        faculty_name: (prof?.role === "faculty" && prof?.full_name)
                            ? prof.full_name
                            : (w.faculty_settings?.name ?? "Unknown"),
                    };
                })
            );

            // Fetch active timetable for assigned load computation
            const { data: activeTT } = await supabase
                .from('generated_timetables')
                .select('matrix_data')
                .eq('institution_id', instId)
                .eq('is_active', true)
                .maybeSingle();

            // Compute per-faculty slot count from active timetable
            const computedLoadMap: Record<string, number> = {};
            if (activeTT?.matrix_data) {
                const raw = activeTT.matrix_data;
                const slots: Array<{ faculty_id?: string; faculty?: string }> = Array.isArray(raw) ? raw : (raw?.schedule ?? []);
                slots.forEach((s) => {
                    const fid = s.faculty_id ?? s.faculty ?? null;
                    if (fid) computedLoadMap[fid] = (computedLoadMap[fid] ?? 0) + 1;
                });
            }
            setAssignedLoadMap(computedLoadMap);
        } catch (err) {
            console.error("Manage page fetch error:", err);
        } finally {
            setIsLoading(false);
        }
    }, [supabase]);

    useEffect(() => {
        const timer = setTimeout(() => { void fetchAll(); }, 0);
        return () => clearTimeout(timer);
    }, [fetchAll]);

    if (isLoading) {
        return (
            <div className="h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                <p className="text-sm font-medium">Loading data registry...</p>
            </div>
        );
    }

    const activeRooms = rooms.filter(r => !r.is_archived);
    const activeFaculty = faculty.filter(f => !f.is_archived);

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2">
                    <Database className="w-6 h-6 text-blue-600" />
                    Data Manager
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                    View, edit, and delete individual records across all entity types.
                </p>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-3 gap-4">
                {[
                    { label: "Active Rooms", count: activeRooms.length, icon: Building, color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-500/10" },
                    { label: "Active Faculty", count: activeFaculty.length, icon: Users, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-500/10" },
                    { label: "Workloads", count: workloads.length, icon: BookOpen, color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-500/10" },
                ].map((stat) => (
                    <motion.div
                        key={stat.label}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex items-center gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-sm"
                    >
                        <div className={`w-10 h-10 rounded-lg ${stat.bg} flex items-center justify-center shrink-0`}>
                            <stat.icon className={`w-5 h-5 ${stat.color}`} />
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-slate-900 dark:text-slate-50">{stat.count}</p>
                            <p className="text-xs text-slate-500">{stat.label}</p>
                        </div>
                    </motion.div>
                ))}
            </div>

            {/* ── Data Health Panel ─────────────────────────────────────────── */}
            {(() => {
                const issues: { type: "error" | "warning"; msg: string; tab?: string }[] = [];

                // 1. Empty entities
                if (activeRooms.length === 0)
                    issues.push({ type: "error", msg: "No active rooms configured. The solver needs at least one physical room.", tab: "rooms" });
                if (activeFaculty.length === 0)
                    issues.push({ type: "error", msg: "No active faculty configured. Add faculty profiles before generating.", tab: "faculty" });
                if (workloads.length === 0)
                    issues.push({ type: "error", msg: "No workloads configured. Nothing to schedule.", tab: "workloads" });

                // 2. Orphan workloads (faculty deleted/archived)
                const facIds = new Set(activeFaculty.map(f => f.id));
                const orphans = workloads.filter(w => !facIds.has(w.faculty_id));
                if (orphans.length > 0)
                    issues.push({ type: "error", msg: `${orphans.length} workload(s) have no active assigned faculty. Re-assign or delete them.`, tab: "workloads" });

                // 3. Overloaded active faculty
                const loadMap: Record<string, number> = {};
                workloads.forEach(w => { loadMap[w.faculty_id] = (loadMap[w.faculty_id] || 0) + w.weekly_hours; });
                activeFaculty.forEach(f => {
                    const load = loadMap[f.id] || 0;
                    if (load > f.max_load_hrs)
                        issues.push({ type: "warning", msg: `${f.full_name ?? "Faculty"} is overloaded: ${load} hrs assigned vs ${f.max_load_hrs} hrs max.`, tab: "faculty" });
                });

                // 4. Unresolvable room tags (active rooms only)
                const allTags = new Set(activeRooms.flatMap(r => r.tags || []));
                workloads.filter(w => !w.is_online).forEach(w => {
                    (w.required_tags || []).forEach(tag => {
                        if (!allTags.has(tag))
                            issues.push({ type: "warning", msg: `Workload "${w.subject_code}" needs tag "${tag}" but no room has it.`, tab: "rooms" });
                    });
                });

                // 5. Consecutive > weekly hours
                workloads.forEach(w => {
                    if (w.consecutive_hours > w.weekly_hours)
                        issues.push({ type: "error", msg: `Workload "${w.subject_code}": consecutive hours (${w.consecutive_hours}) > weekly hours (${w.weekly_hours}).`, tab: "workloads" });
                    if (w.weekly_hours % w.consecutive_hours !== 0)
                        issues.push({ type: "warning", msg: `Workload "${w.subject_code}": ${w.weekly_hours} hrs not evenly divisible by ${w.consecutive_hours} consecutive hrs.`, tab: "workloads" });
                });

                if (issues.length === 0) {
                    return (
                        <div className="flex items-center gap-3 px-4 py-3 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-sm text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span className="font-medium">Data looks healthy</span>
                            <span className="text-emerald-600/70 dark:text-emerald-400/70">— No validation issues found across rooms, faculty, and workloads.</span>
                        </div>
                    );
                }

                const errors = issues.filter(i => i.type === "error");
                const warnings = issues.filter(i => i.type === "warning");

                return (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-sm overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                                <AlertTriangle className="w-4 h-4 text-amber-500" />
                                Data Health
                            </div>
                            <div className="flex gap-2 text-[11px]">
                                {errors.length > 0 && <span className="bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-full font-semibold">{errors.length} error{errors.length !== 1 ? "s" : ""}</span>}
                                {warnings.length > 0 && <span className="bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full font-semibold">{warnings.length} warning{warnings.length !== 1 ? "s" : ""}</span>}
                            </div>
                        </div>
                        <div className="divide-y divide-slate-50 dark:divide-slate-800/60">
                            {issues.slice(0, 8).map((issue, i) => (
                                <div
                                    key={i}
                                    className={`flex items-start gap-3 px-4 py-2.5 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/40 transition-colors ${
                                        issue.type === "error" ? "border-l-2 border-red-400" : "border-l-2 border-amber-400"
                                    }`}
                                    onClick={() => issue.tab && setActiveTab(issue.tab)}
                                >
                                    {issue.type === "error"
                                        ? <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                                        : <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />}
                                    <span className={issue.type === "error" ? "text-red-700 dark:text-red-300" : "text-amber-700 dark:text-amber-300"}>{issue.msg}</span>
                                    {issue.tab && <span className="ml-auto text-[10px] text-slate-400 shrink-0">→ {issue.tab}</span>}
                                </div>
                            ))}
                            {issues.length > 8 && (
                                <div className="px-4 py-2 text-[11px] text-slate-400 text-center">+{issues.length - 8} more issues hidden</div>
                            )}
                        </div>
                    </div>
                );
            })()}

            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="bg-slate-100 dark:bg-slate-900 p-1">
                    <TabsTrigger value="rooms" className="flex items-center gap-2">
                        <Building className="w-4 h-4" /> Room Directory
                    </TabsTrigger>
                    <TabsTrigger value="faculty" className="flex items-center gap-2">
                        <Users className="w-4 h-4" /> Faculty Roster
                    </TabsTrigger>
                    <TabsTrigger value="workloads" className="flex items-center gap-2">
                        <BookOpen className="w-4 h-4" /> Workload Registry
                    </TabsTrigger>
                    <TabsTrigger value="archived" className="flex items-center gap-2">
                        <Archive className="w-4 h-4" /> Archived
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="rooms" className="mt-4">
                    <RoomGrid
                        data={rooms}
                        institutionId={institutionId}
                        onDataChange={fetchAll}
                    />
                </TabsContent>

                <TabsContent value="faculty" className="mt-4">
                    <FacultyGrid
                        data={faculty}
                        institutionId={institutionId}
                        onDataChange={fetchAll}
                        workloads={workloads}
                        assignedLoadMap={assignedLoadMap}
                    />
                </TabsContent>

                <TabsContent value="workloads" className="mt-4">
                    <WorkloadGrid
                        data={workloads}
                        institutionId={institutionId}
                        onDataChange={fetchAll}
                    />
                </TabsContent>

                <TabsContent value="archived" className="mt-4">
                    <div className="space-y-6">
                        {/* Archived Rooms */}
                        <div>
                            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                                <Building className="w-4 h-4 text-purple-500" />
                                Archived Rooms ({rooms.filter(r => r.is_archived).length})
                            </h3>
                            {rooms.filter(r => r.is_archived).length === 0 ? (
                                <p className="text-sm text-slate-400 italic">No archived rooms.</p>
                            ) : (
                                <div className="space-y-2">
                                    {rooms.filter(r => r.is_archived).map(r => (
                                        <div key={r.id} className="flex items-center justify-between p-3 rounded-lg border border-amber-200 dark:border-amber-500/20 bg-amber-50/50 dark:bg-amber-500/5">
                                            <div>
                                                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{r.name}</p>
                                                <p className="text-xs text-slate-400">{r.type} · Capacity {r.capacity}</p>
                                            </div>
                                            <button
                                                disabled={restoringId === r.id}
                                                onClick={async () => {
                                                    setRestoringId(r.id);
                                                    try {
                                                        let q = supabase.from("rooms").update({ is_archived: false }).eq("id", r.id);
                                                        if (institutionId) q = q.eq("institution_id", institutionId);
                                                        const { error } = await q;
                                                        if (error) throw error;
                                                        toast.success(`Restored room "${r.name}"`);
                                                        void fetchAll();
                                                    } catch (err) {
                                                        toast.error("Failed to restore room: " + (err instanceof Error ? err.message : "Unknown error"));
                                                    } finally {
                                                        setRestoringId(null);
                                                    }
                                                }}
                                                className="flex items-center gap-1.5 text-xs text-emerald-600 hover:text-emerald-700 font-medium px-3 py-1.5 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors disabled:opacity-50"
                                            >
                                                {restoringId === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />} Restore
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        {/* Archived Faculty */}
                        <div>
                            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                                <Users className="w-4 h-4 text-blue-500" />
                                Archived Faculty ({faculty.filter(f => f.is_archived).length})
                            </h3>
                            {faculty.filter(f => f.is_archived).length === 0 ? (
                                <p className="text-sm text-slate-400 italic">No archived faculty.</p>
                            ) : (
                                <div className="space-y-2">
                                    {faculty.filter(f => f.is_archived).map(f => (
                                        <div key={f.id} className="flex items-center justify-between p-3 rounded-lg border border-amber-200 dark:border-amber-500/20 bg-amber-50/50 dark:bg-amber-500/5">
                                            <div>
                                                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{f.full_name ?? "Unknown"}</p>
                                                <p className="text-xs text-slate-400">Max {f.max_load_hrs} hrs/wk</p>
                                            </div>
                                            <button
                                                disabled={restoringId === f.id}
                                                onClick={async () => {
                                                    setRestoringId(f.id);
                                                    try {
                                                        let q = supabase.from("faculty_settings").update({ is_archived: false }).eq("id", f.id);
                                                        if (institutionId) q = q.eq("institution_id", institutionId);
                                                        const { error } = await q;
                                                        if (error) throw error;
                                                        toast.success(`Restored faculty "${f.full_name ?? "member"}"`);
                                                        void fetchAll();
                                                    } catch (err) {
                                                        toast.error("Failed to restore faculty: " + (err instanceof Error ? err.message : "Unknown error"));
                                                    } finally {
                                                        setRestoringId(null);
                                                    }
                                                }}
                                                className="flex items-center gap-1.5 text-xs text-emerald-600 hover:text-emerald-700 font-medium px-3 py-1.5 rounded-md hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors disabled:opacity-50"
                                            >
                                                {restoringId === f.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />} Restore
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </TabsContent>
            </Tabs>
        </div>
    );
}
