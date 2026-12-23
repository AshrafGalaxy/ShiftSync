"use client";

import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Database, Building, Users, BookOpen, Loader2, Archive, RotateCcw, AlertTriangle, CheckCircle2, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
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
            <div className="text-muted-foreground flex h-[60vh] flex-col items-center justify-center gap-3 text-sm">
                <Loader2 className="size-6 animate-spin opacity-60" />
                <p>Loading data registry...</p>
            </div>
        );
    }

    const activeRooms = rooms.filter(r => !r.is_archived);
    const activeFaculty = faculty.filter(f => !f.is_archived);

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
                    <Database className="text-muted-foreground size-5" />
                    Data Manager
                </h1>
                <p className="text-muted-foreground text-sm">
                    View, edit, and delete individual records across all entity types.
                </p>
            </div>

            {/* Summary Stats */}
            <div className="*:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:shadow-xs sm:grid-cols-3">
                {[
                    { label: "Active Rooms", count: activeRooms.length, icon: Building },
                    { label: "Active Faculty", count: activeFaculty.length, icon: Users },
                    { label: "Workloads", count: workloads.length, icon: BookOpen },
                ].map((stat) => {
                    const Icon = stat.icon;
                    return (
                        <Card key={stat.label} className="gap-2 py-5">
                            <CardHeader className="gap-2 pb-0">
                                <div className="bg-muted text-muted-foreground flex size-7 items-center justify-center rounded-lg border">
                                    <Icon className="size-4" />
                                </div>
                                <CardDescription>{stat.label}</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="text-3xl leading-none font-medium tracking-tight tabular-nums">
                                    {stat.count}
                                </div>
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* Data Health Panel */}
            {(() => {
                const issues: { type: "error" | "warning"; msg: string; tab?: string }[] = [];

                if (activeRooms.length === 0)
                    issues.push({ type: "error", msg: "No active rooms configured. The solver needs at least one physical room.", tab: "rooms" });
                if (activeFaculty.length === 0)
                    issues.push({ type: "error", msg: "No active faculty configured. Add faculty profiles before generating.", tab: "faculty" });
                if (workloads.length === 0)
                    issues.push({ type: "error", msg: "No workloads configured. Nothing to schedule.", tab: "workloads" });

                const facIds = new Set(activeFaculty.map(f => f.id));
                const orphans = workloads.filter(w => !facIds.has(w.faculty_id));
                if (orphans.length > 0)
                    issues.push({ type: "error", msg: `${orphans.length} workload(s) have no active assigned faculty. Re-assign or delete them.`, tab: "workloads" });

                const loadMap: Record<string, number> = {};
                workloads.forEach(w => { loadMap[w.faculty_id] = (loadMap[w.faculty_id] || 0) + w.weekly_hours; });
                activeFaculty.forEach(f => {
                    const load = loadMap[f.id] || 0;
                    if (load > f.max_load_hrs)
                        issues.push({ type: "warning", msg: `${f.full_name ?? "Faculty"} is overloaded: ${load} hrs assigned vs ${f.max_load_hrs} hrs max.`, tab: "faculty" });
                });

                const allTags = new Set(activeRooms.flatMap(r => r.tags || []));
                workloads.filter(w => !w.is_online).forEach(w => {
                    (w.required_tags || []).forEach(tag => {
                        if (!allTags.has(tag))
                            issues.push({ type: "warning", msg: `Workload "${w.subject_code}" needs tag "${tag}" but no room has it.`, tab: "rooms" });
                    });
                });

                workloads.forEach(w => {
                    if (w.consecutive_hours > w.weekly_hours)
                        issues.push({ type: "error", msg: `Workload "${w.subject_code}": consecutive hours (${w.consecutive_hours}) > weekly hours (${w.weekly_hours}).`, tab: "workloads" });
                    if (w.weekly_hours % w.consecutive_hours !== 0)
                        issues.push({ type: "warning", msg: `Workload "${w.subject_code}": ${w.weekly_hours} hrs not evenly divisible by ${w.consecutive_hours} consecutive hrs.`, tab: "workloads" });
                });

                if (issues.length === 0) {
                    return (
                        <div className="bg-muted/30 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm">
                            <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span className="font-medium">Data looks healthy</span>
                            <span className="text-muted-foreground">— No validation issues found across rooms, faculty, and workloads.</span>
                        </div>
                    );
                }

                const errors = issues.filter(i => i.type === "error");
                const warnings = issues.filter(i => i.type === "warning");

                return (
                    <div className="bg-card overflow-hidden rounded-xl border shadow-xs">
                        <div className="bg-muted/40 flex items-center justify-between border-b px-4 py-2.5">
                            <div className="flex items-center gap-2 text-sm font-medium">
                                <AlertTriangle className="size-4 text-amber-500" />
                                Data Health
                            </div>
                            <div className="flex gap-2">
                                {errors.length > 0 && (
                                    <Badge variant="destructive" className="text-[11px] tabular-nums">
                                        {errors.length} error{errors.length !== 1 ? "s" : ""}
                                    </Badge>
                                )}
                                {warnings.length > 0 && (
                                    <Badge variant="outline" className="text-[11px] tabular-nums">
                                        {warnings.length} warning{warnings.length !== 1 ? "s" : ""}
                                    </Badge>
                                )}
                            </div>
                        </div>
                        <div className="divide-y">
                            {issues.slice(0, 8).map((issue, i) => (
                                <button
                                    key={i}
                                    type="button"
                                    className="hover:bg-muted/30 flex w-full items-start gap-3 px-4 py-2.5 text-left text-sm transition-colors"
                                    onClick={() => issue.tab && setActiveTab(issue.tab)}
                                >
                                    {issue.type === "error"
                                        ? <AlertCircle className="text-destructive mt-0.5 size-4 shrink-0" />
                                        : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />}
                                    <span className="flex-1">{issue.msg}</span>
                                    {issue.tab && (
                                        <span className="text-muted-foreground ml-auto shrink-0 text-xs">
                                            → {issue.tab}
                                        </span>
                                    )}
                                </button>
                            ))}
                            {issues.length > 8 && (
                                <div className="text-muted-foreground px-4 py-2 text-center text-xs">
                                    +{issues.length - 8} more issues hidden
                                </div>
                            )}
                        </div>
                    </div>
                );
            })()}

            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList>
                    <TabsTrigger value="rooms" className="flex items-center gap-2">
                        <Building className="size-4" /> Room Directory
                    </TabsTrigger>
                    <TabsTrigger value="faculty" className="flex items-center gap-2">
                        <Users className="size-4" /> Faculty Roster
                    </TabsTrigger>
                    <TabsTrigger value="workloads" className="flex items-center gap-2">
                        <BookOpen className="size-4" /> Workload Registry
                    </TabsTrigger>
                    <TabsTrigger value="archived" className="flex items-center gap-2">
                        <Archive className="size-4" /> Archived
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
                        <div>
                            <h3 className="mb-3 flex items-center gap-2 text-sm font-medium">
                                <Building className="text-muted-foreground size-4" />
                                Archived Rooms ({rooms.filter(r => r.is_archived).length})
                            </h3>
                            {rooms.filter(r => r.is_archived).length === 0 ? (
                                <p className="text-muted-foreground text-sm">No archived rooms.</p>
                            ) : (
                                <div className="space-y-2">
                                    {rooms.filter(r => r.is_archived).map(r => (
                                        <div key={r.id} className="bg-card flex items-center justify-between rounded-lg border p-3">
                                            <div>
                                                <p className="text-sm font-medium">{r.name}</p>
                                                <p className="text-muted-foreground text-xs">{r.type} · Capacity {r.capacity}</p>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant="outline"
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
                                            >
                                                {restoringId === r.id ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <RotateCcw className="mr-1.5 size-3.5" />}
                                                Restore
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div>
                            <h3 className="mb-3 flex items-center gap-2 text-sm font-medium">
                                <Users className="text-muted-foreground size-4" />
                                Archived Faculty ({faculty.filter(f => f.is_archived).length})
                            </h3>
                            {faculty.filter(f => f.is_archived).length === 0 ? (
                                <p className="text-muted-foreground text-sm">No archived faculty.</p>
                            ) : (
                                <div className="space-y-2">
                                    {faculty.filter(f => f.is_archived).map(f => (
                                        <div key={f.id} className="bg-card flex items-center justify-between rounded-lg border p-3">
                                            <div>
                                                <p className="text-sm font-medium">{f.full_name ?? "Unknown"}</p>
                                                <p className="text-muted-foreground text-xs">Max {f.max_load_hrs} hrs/wk</p>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant="outline"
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
                                            >
                                                {restoringId === f.id ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <RotateCcw className="mr-1.5 size-3.5" />}
                                                Restore
                                            </Button>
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
