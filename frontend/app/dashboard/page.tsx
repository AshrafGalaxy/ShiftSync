"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Play, CheckCircle2, Clock, Users, Building, GraduationCap, Database, Loader2, RefreshCcw, AlertOctagon, Download, Settings, UploadCloud, FlaskConical, BookOpen, ChevronRight, BarChart3, AlertCircle, ScrollText, AlertTriangle, XCircle, Lightbulb } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { createClient } from "@/utils/supabase/client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import RoomForm from "@/components/forms/RoomForm";
import FacultyForm from "@/components/forms/FacultyForm";
import InstitutionForm from "@/components/forms/InstitutionForm";
import WorkloadForm from "@/components/forms/WorkloadForm";
import CsvUploadManager from "@/components/forms/CsvUploadManager";
import SpreadsheetEditor from "@/components/SpreadsheetEditor";
import TemplateManager from "@/components/TemplateManager";
import SolverConsoleModal from "@/components/SolverConsoleModal";

export default function DashboardOverview() {
    const [isMounted, setIsMounted] = useState(false);
    const [isSolverModalOpen, setIsSolverModalOpen] = useState(false);
    const readinessSeqRef = useRef(0);
    const readinessAbortRef = useRef<AbortController | null>(null);
    interface ReadinessIssue {
        type?: string;
        constraint?: string;
        message?: string;
        detail?: string;
        fix?: string;
        tab_hint?: string;
        [key: string]: unknown;
    }
    const [readiness, setReadiness] = useState<{ ready: boolean; score: number; critical: ReadinessIssue[]; warnings: ReadinessIssue[]; total_issues: number } | null>(null);
    const [currentPayload, setCurrentPayload] = useState<Record<string, unknown> | null>(null);
    const [isDbReady, setIsDbReady] = useState<boolean>(false);
    const [lastRunLogs, setLastRunLogs] = useState<string[]>([]);
    const [lastRunScore, setLastRunScore] = useState<number | null>(null);
    const [showAllLogs, setShowAllLogs] = useState(false);
    const [liveLogs, setLiveLogs] = useState<string[]>([]);
    const [isLiveStreaming, setIsLiveStreaming] = useState(false);
    const liveLogsEndRef = useRef<HTMLDivElement | null>(null);

    const [stats, setStats] = useState<{ name: string; value: number | string; icon: React.ComponentType<{ className?: string }>; tone: "neutral" | "warning" | "destructive"; sub?: string; scheduledPct?: number }[]>([
        { name: "Total Faculty", value: 0, icon: Users, tone: "neutral" },
        { name: "Available Rooms", value: 0, icon: Building, tone: "neutral" },
        { name: "Weekly Demand", value: "0 hrs", icon: GraduationCap, tone: "neutral" },
        { name: "Grid Load", value: "0%", icon: Database, tone: "neutral" },
    ]);
    const [lastGenerationDate, setLastGenerationDate] = useState<string | null>(null);
    const [lastGenSummary, setLastGenSummary] = useState<{score:number|null; slots:number; status:string; date:string} | null>(null);
    const [instId, setInstId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState("global");

    const router = useRouter();

    const [supabase] = useState(() => createClient());

    useEffect(() => {
        const timer = setTimeout(() => { setIsMounted(true); }, 0);
        return () => clearTimeout(timer);
    }, []);

    
    const buildDynamicPayload = async (instId: string) => {
        const [{ data: inst }, { data: rooms }, { data: facSettings }, { data: allWorkloads }] = await Promise.all([
            supabase.from("institutions").select("*").eq("id", instId).single(),
            supabase.from("rooms").select("*").eq("institution_id", instId).eq("is_archived", false),
            supabase.from("faculty_settings").select("*").eq("institution_id", instId).eq("is_archived", false),
            supabase.from("workloads").select("*").eq("institution_id", instId),
        ]);

        if (!facSettings || facSettings.length === 0) return null;

        // Single bulk query grouped client-side (eliminates N+1)
        const workloadsByFaculty = new Map<string, typeof allWorkloads>();
        (allWorkloads || []).forEach((w) => {
            const list = workloadsByFaculty.get(w.faculty_id) ?? [];
            list.push(w);
            workloadsByFaculty.set(w.faculty_id, list);
        });

        const mappedFaculties = facSettings.map((facSetting) => {
            const workloads = workloadsByFaculty.get(facSetting.id) ?? [];
            const realName = facSetting.name || facSetting.faculty_csv_id || `Faculty ${facSetting.id.slice(0, 8)}`;
            return {
                id: facSetting.id,
                name: realName,
                shift: (!facSetting.shift_hours || facSetting.shift_hours.length === 0) ? (inst?.time_slots || []) : facSetting.shift_hours,
                max_load_hrs: facSetting.max_load_hrs,
                max_continuous_hrs: facSetting.max_continuous_hrs || inst?.max_continuous_lectures || 3,
                blocked_slots: (facSetting.blocked_slots || []).filter((s: { day?: string; time?: number }) => s.day && s.time !== undefined),
                class_teacher_for: facSetting.class_teacher_for,
                workload: workloads.map(w => ({
                    id: w.id,
                    type: w.type || "Theory",
                    subject: w.subject_code || "Unknown Subject",
                    target_groups: Array.isArray(w.target_groups) ? w.target_groups : [],
                    hours: w.weekly_hours || 1,
                    consecutive_hours: w.consecutive_hours || 1,
                    required_tags: Array.isArray(w.required_tags) ? w.required_tags : [],
                    min_room_capacity: typeof w.min_room_capacity === "number" && w.min_room_capacity > 0 ? w.min_room_capacity : null,
                    is_online: w.is_online || false,
                })),
            };
        });

        let customRules: Array<Record<string, unknown>> = [];
        const storedPins = localStorage.getItem(`pinned_classes_${instId}`);
        if (storedPins) {
            try {
                const pins = JSON.parse(storedPins);
                if (Array.isArray(pins)) {
                    customRules = pins.map((pin: string, index: number) => {
                        let wId = "";
                        let room = "";
                        let day = "";
                        let slot = "";
                        if (pin.startsWith("[")) {
                            const parsed = JSON.parse(pin) as [string, string, string, number];
                            [wId, room, day] = parsed;
                            slot = String(parsed[3]);
                        } else {
                            const parts = pin.split("|");
                            [wId, room, day, slot] = parts;
                        }
                        return {
                            id: `PIN_${index}`,
                            condition_field: "workload_id",
                            condition_operator: "EQUALS",
                            condition_value: wId,
                            action_type: "FORCE_PIN",
                            action_value: `${room}|${day}|${slot}`,
                        };
                    }).filter((r) => Boolean(r.condition_value));
                }
            } catch {
                // ignore malformed stored pins
            }
        }

        const lunchMap: Record<string, number> = {};
        const rawLunch = inst?.lunch_slot;
        if (rawLunch && typeof rawLunch === "object" && !Array.isArray(rawLunch)) {
            Object.assign(lunchMap, rawLunch);
        } else {
            const lunchHour = typeof rawLunch === "number" ? rawLunch : 13;
            (inst?.days_active || []).forEach((day: string) => { lunchMap[day] = lunchHour; });
        }
        (inst?.days_active || []).forEach((day: string) => {
            if (!(day in lunchMap)) lunchMap[day] = 13;
        });

        const rawPrefs = (inst?.solver_preferences && typeof inst.solver_preferences === "object" && !Array.isArray(inst.solver_preferences))
            ? inst.solver_preferences
            : {};
        const rawGroupSizes = (inst?.group_sizes && typeof inst.group_sizes === "object" && !Array.isArray(inst.group_sizes))
            ? inst.group_sizes
            : {};

        return {
            college_settings: {
                days_active: inst?.days_active || [],
                time_slots: inst?.time_slots || [],
                lunch_slot: lunchMap,
                max_continuous_lectures: inst?.max_continuous_lectures ?? 3,
                group_sizes: rawGroupSizes,
                solver_preferences: rawPrefs,
                custom_rules: customRules,
            },
            rooms_config: {
                rooms: rooms?.map(r => ({ id: r.name, type: r.type, capacity: r.capacity, tags: r.tags })) || [],
            },
            faculty: mappedFaculties,
        };
    };

    const fetchReadiness = async (instId: string) => {
        const seq = ++readinessSeqRef.current;
        readinessAbortRef.current?.abort();
        const controller = new AbortController();
        readinessAbortRef.current = controller;
        try {
            const payload = await buildDynamicPayload(instId);
            if (!payload || seq !== readinessSeqRef.current) return;
            setCurrentPayload(payload);
            const res = await fetch("/api/readiness", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });
            if (res.ok && seq === readinessSeqRef.current) {
                const data = await res.json();
                setReadiness(data);
            }
        } catch (e) {
            if (e instanceof Error && e.name === "AbortError") return;
            console.error("Failed to fetch readiness", e);
        }
    };

    const fetchDashboardStats = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data: profile } = await supabase.from("profiles").select("institution_id").eq("id", user.id).maybeSingle();
            if (!profile?.institution_id) return;

            const instId = profile.institution_id;
            setInstId(instId);

            // Fetch active data for capacity heatmap density calculation
            const [instRes, facRes, roomsRes, workloadsRes, latestRes] = await Promise.all([
                supabase.from("institutions").select("days_active, time_slots, lunch_slot").eq("id", instId).maybeSingle(),
                supabase.from("faculty_settings").select("*", { count: "exact", head: true }).eq("institution_id", instId).eq("is_archived", false),
                supabase.from("rooms").select("id").eq("institution_id", instId).eq("is_archived", false),
                supabase.from("workloads").select("weekly_hours").eq("institution_id", instId),
                supabase
                    .from("generated_timetables")
                    .select("created_at, status, matrix_data")
                    .eq("institution_id", instId)
                    .order("created_at", { ascending: false })
                    .limit(1)
                    .maybeSingle(),
            ]);

            const inst = instRes.data;
            const facultyCount = facRes.count ?? 0;
            const roomCount = roomsRes.data?.length || 0;
            const workloads = workloadsRes.data;
            const workloadsCount = workloads?.length || 0;

            const activeDays: string[] = Array.isArray(inst?.days_active) ? inst.days_active : [];
            const timeSlots: number[] = Array.isArray(inst?.time_slots) ? inst.time_slots : [];
            const rawLunch = inst?.lunch_slot;
            const totalCapacity = activeDays.reduce((sum, d) => {
                const lunch = rawLunch && typeof rawLunch === "object" && !Array.isArray(rawLunch)
                    ? (rawLunch as Record<string, unknown>)[d]
                    : rawLunch;
                const availableSlots = typeof lunch === "number"
                    ? timeSlots.filter((t) => t !== lunch).length
                    : timeSlots.length;
                return sum + availableSlots * roomCount;
            }, 0);

            const totalDemand = workloads?.reduce((acc, w) => acc + (w.weekly_hours || 0), 0) || 0;
            const densityRatio = totalCapacity > 0 ? Math.round((totalDemand / totalCapacity) * 100) : 0;

            // Determine density tone
            let densityTone: "neutral" | "warning" | "destructive" = "neutral";
            let densityAlert = "";
            if (densityRatio > 85) { densityTone = "warning"; }
            if (densityRatio > 100) { densityTone = "destructive"; densityAlert = "!"; }

            const latestTs = latestRes.data;
            let latestSlots = 0;
            if (latestTs) {
                const schedule = Array.isArray(latestTs.matrix_data)
                    ? latestTs.matrix_data
                    : (latestTs.matrix_data?.schedule ?? []);
                latestSlots = schedule.length;
                setLastGenSummary({
                    score: latestTs.matrix_data?.optimality_score ?? null,
                    slots: latestSlots,
                    status: latestTs.status,
                    date: new Date(latestTs.created_at).toLocaleString(),
                });
            }

            setIsDbReady(facultyCount > 0 && roomCount > 0);
            if (facultyCount > 0 && roomCount > 0) void fetchReadiness(instId);

            setStats([
                { name: "Total Faculty", value: facultyCount, icon: Users, tone: facultyCount === 0 ? "warning" : "neutral", sub: "Active teaching staff" },
                { name: "Available Rooms", value: roomCount, icon: Building, tone: roomCount === 0 ? "warning" : "neutral", sub: "Active theory & lab rooms" },
                {
                    name: "Weekly Demand",
                    value: `${totalDemand} hrs`,
                    sub: `${workloadsCount} workload${workloadsCount !== 1 ? "s" : ""} configured`,
                    icon: GraduationCap,
                    tone: totalDemand === 0 ? "warning" : "neutral",
                    scheduledPct: latestSlots > 0 && totalDemand > 0 ? Math.min(100, Math.round((latestSlots / totalDemand) * 100)) : undefined,
                },
                { name: "Grid Load", value: `${densityRatio}%${densityAlert}`, icon: Database, tone: densityTone, sub: "Demand vs room capacity" },
            ]);

            if (latestTs) {
                const date = new Date(latestTs.created_at);
                setLastGenerationDate(date.toLocaleString());
            }

        } catch (err) {
            console.error("Failed to load stats", err);
        }
    };

    const fetchStatsRef = useRef<() => Promise<void>>(async () => {});
    useEffect(() => {
        fetchStatsRef.current = fetchDashboardStats;
    });

    useEffect(() => {
        const timer = setTimeout(() => { void fetchStatsRef.current(); }, 0);
        return () => {
            clearTimeout(timer);
            readinessAbortRef.current?.abort();
        };
    }, []);


    // ── Demo Presets ──────────────────────────────────────────────────────────
    const DEMO_PRESETS = [
        {
            label: "[A] Perfect Fit — CS Dept, 100% solvable",
            description: "5 faculty · 5 rooms · 2 divisions · all constraints satisfiable. Generates a clean timetable with optimality score ≥ 85. Use to demo the full timetable grid, Google Calendar export, and faculty substitution flow.",
            json: {
                college_settings: { days_active: ["Mon","Tue","Wed","Thu","Fri"], time_slots: [8,9,10,11,12,13,14,15,16], lunch_slot: {"Mon":13,"Tue":13,"Wed":13,"Thu":13,"Fri":13}, max_continuous_lectures: 3, custom_rules: [] },
                rooms_config: { rooms: [
                    {id:"D201",type:"theory",capacity:80,tags:[]},
                    {id:"D205",type:"theory",capacity:80,tags:[]},
                    {id:"D207",type:"theory",capacity:80,tags:[]},
                    {id:"Lab1",type:"lab",capacity:40,tags:["Computer_Lab"]},
                    {id:"Lab2",type:"lab",capacity:40,tags:["Computer_Lab"]}
                ]},
                faculty: [
                    { id:"F001", name:"Dr. Mehra", shift:[8,9,10,11,12,13,14,15,16], max_load_hrs:14, max_continuous_hrs:3, blocked_slots:[], class_teacher_for:"SY-A",
                      workload:[ {id:"W1",type:"Theory",subject:"Data Structures",target_groups:["SY-A"],hours:4,consecutive_hours:1,required_tags:[],is_online:false}, {id:"W2",type:"Theory",subject:"Data Structures",target_groups:["SY-B"],hours:4,consecutive_hours:1,required_tags:[],is_online:false} ] },
                    { id:"F002", name:"Prof. Khan", shift:[8,9,10,11,12,13,14,15,16], max_load_hrs:16, max_continuous_hrs:3, blocked_slots:[], class_teacher_for:"SY-B",
                      workload:[ {id:"W3",type:"Theory",subject:"DBMS",target_groups:["SY-A"],hours:3,consecutive_hours:1,required_tags:[],is_online:false}, {id:"W4",type:"Theory",subject:"DBMS",target_groups:["SY-B"],hours:3,consecutive_hours:1,required_tags:[],is_online:false} ] },
                    { id:"F003", name:"Dr. Patel", shift:[8,9,10,11,12,13,14,15,16], max_load_hrs:14, max_continuous_hrs:3, blocked_slots:[], class_teacher_for:"",
                      workload:[ {id:"W5",type:"Lab",subject:"CS Lab",target_groups:["SY-A"],hours:4,consecutive_hours:2,required_tags:["Computer_Lab"],is_online:false}, {id:"W6",type:"Lab",subject:"CS Lab",target_groups:["SY-B"],hours:4,consecutive_hours:2,required_tags:["Computer_Lab"],is_online:false} ] },
                    { id:"F004", name:"Dr. Sharma", shift:[9,10,11,12,13,14,15,16], max_load_hrs:12, max_continuous_hrs:2, blocked_slots:[{day:"Wed",time:9},{day:"Wed",time:10}], class_teacher_for:"",
                      workload:[ {id:"W7",type:"Theory",subject:"OS Concepts",target_groups:["SY-A"],hours:3,consecutive_hours:1,required_tags:[],is_online:false}, {id:"W8",type:"Theory",subject:"OS Concepts",target_groups:["SY-B"],hours:3,consecutive_hours:1,required_tags:[],is_online:false} ] },
                    { id:"F005", name:"Ms. Verma", shift:[8,9,10,11,12,13,14], max_load_hrs:10, max_continuous_hrs:2, blocked_slots:[], class_teacher_for:"",
                       workload:[ {id:"W9",type:"Theory",subject:"Math-III",target_groups:["SY-A"],hours:3,consecutive_hours:1,required_tags:[],is_online:false}, {id:"W10",type:"Theory",subject:"Math-III",target_groups:["SY-B"],hours:3,consecutive_hours:1,required_tags:[],is_online:false} ] }
                ]
            }
        },
        {
            label: "[B] Overflow — Ghost-Room, missing lab type",
            description: "5 faculty · 3 lab workloads require 'Dual_Screen' tag · NO room has that tag → solver assigns them to GHOST_ROOM (TBD) → 'success_with_overflow'. Yellow overflow banner appears on the timetable showing slots needing manual room assignment.",
            json: {
                college_settings: { days_active: ["Mon","Tue","Wed","Thu","Fri"], time_slots: [8,9,10,11,12,13,14,15,16], lunch_slot: {"Mon":13,"Tue":13,"Wed":13,"Thu":13,"Fri":13}, max_continuous_lectures: 3, custom_rules: [] },
                rooms_config: { rooms: [
                    {id:"A101",type:"theory",capacity:80,tags:[]},
                    {id:"A102",type:"theory",capacity:80,tags:[]},
                    {id:"LabX",type:"lab",capacity:30,tags:["Computer_Lab"]}
                ]},
                faculty: [
                    { id:"F001", name:"Dr. Mehra", shift:[8,9,10,11,12,13,14,15,16], max_load_hrs:16, max_continuous_hrs:3, blocked_slots:[], class_teacher_for:"TY-A",
                      workload:[
                        {id:"W1",type:"Theory",subject:"Networks",target_groups:["TY-A"],hours:4,consecutive_hours:1,required_tags:[],is_online:false},
                        {id:"W2",type:"Theory",subject:"Networks",target_groups:["TY-B"],hours:4,consecutive_hours:1,required_tags:[],is_online:false},
                        {id:"W3",type:"Lab",subject:"Networks Lab (Overflow)",target_groups:["TY-A"],hours:4,consecutive_hours:2,required_tags:["Dual_Screen"],is_online:false}
                      ] },
                    { id:"F002", name:"Prof. Khan", shift:[8,9,10,11,12,13,14,15,16], max_load_hrs:16, max_continuous_hrs:3, blocked_slots:[], class_teacher_for:"TY-B",
                      workload:[
                        {id:"W4",type:"Theory",subject:"Algorithms",target_groups:["TY-A"],hours:3,consecutive_hours:1,required_tags:[],is_online:false},
                        {id:"W5",type:"Theory",subject:"Algorithms",target_groups:["TY-B"],hours:3,consecutive_hours:1,required_tags:[],is_online:false},
                        {id:"W6",type:"Lab",subject:"Algo Lab (Overflow)",target_groups:["TY-B"],hours:4,consecutive_hours:2,required_tags:["Dual_Screen"],is_online:false}
                      ] },
                    { id:"F003", name:"Dr. Patel", shift:[8,9,10,11,12,13,14,15,16], max_load_hrs:14, max_continuous_hrs:3, blocked_slots:[], class_teacher_for:"",
                      workload:[
                        {id:"W7",type:"Lab",subject:"CS Lab",target_groups:["TY-A"],hours:4,consecutive_hours:2,required_tags:["Computer_Lab"],is_online:false},
                        {id:"W8",type:"Lab",subject:"Project Lab (Overflow)",target_groups:["TY-B"],hours:4,consecutive_hours:2,required_tags:["Dual_Screen"],is_online:false}
                      ] },
                    { id:"F004", name:"Dr. Sharma", shift:[8,9,10,11,12,13,14,15,16], max_load_hrs:12, max_continuous_hrs:2, blocked_slots:[], class_teacher_for:"",
                      workload:[{id:"W9",type:"Theory",subject:"OS Concepts",target_groups:["TY-A","TY-B"],hours:3,consecutive_hours:1,required_tags:[],is_online:false}] },
                    { id:"F005", name:"Ms. Verma", shift:[8,9,10,11,12,13,14], max_load_hrs:10, max_continuous_hrs:2, blocked_slots:[], class_teacher_for:"",
                      workload:[{id:"W10",type:"Theory",subject:"Math-III",target_groups:["TY-A","TY-B"],hours:3,consecutive_hours:1,required_tags:[],is_online:false}] }
                ]
            }
        },

        {
            label: "[C] Infeasible — Conflict Diagnosis Demo",
            description: "1 faculty · 16 hours of workload · only 20 available slots · mathematically impossible. Solver returns INFEASIBLE → ConflictRefinerModal opens with human-readable bottleneck analysis.",
            json: {
                college_settings: { days_active: ["Mon","Tue","Wed","Thu","Fri"], time_slots: [8,9,10,11,12], lunch_slot: {"Mon":12,"Tue":12,"Wed":12,"Thu":12,"Fri":12}, max_continuous_lectures: 2, custom_rules: [] },
                rooms_config: { rooms: [
                    {id:"R1",type:"theory",capacity:60,tags:[]}
                ]},
                faculty: [
                    { id:"F001", name:"Dr. Overloaded", shift:[8,9,10,11], max_load_hrs:8, max_continuous_hrs:2, blocked_slots:[{day:"Mon",time:8},{day:"Mon",time:9},{day:"Tue",time:8},{day:"Tue",time:9},{day:"Wed",time:8}], class_teacher_for:"FY-A",
                      workload:[
                        {id:"W1",type:"Theory",subject:"Subject-A",target_groups:["FY-A"],hours:4,consecutive_hours:1,required_tags:[],is_online:false},
                        {id:"W2",type:"Theory",subject:"Subject-B",target_groups:["FY-A"],hours:4,consecutive_hours:1,required_tags:[],is_online:false},
                        {id:"W3",type:"Theory",subject:"Subject-C",target_groups:["FY-A"],hours:4,consecutive_hours:1,required_tags:[],is_online:false},
                        {id:"W4",type:"Theory",subject:"Subject-D",target_groups:["FY-A"],hours:4,consecutive_hours:1,required_tags:[],is_online:false}
                      ] }
                ]
            }
        }
    ];
    const [selectedPreset, setSelectedPreset] = useState(0);
    const [jsonPayload, setJsonPayload] = useState(JSON.stringify(DEMO_PRESETS[0].json, null, 2));


    // JSON parsing bypass code left unchanged below 
    const [isSeeding, setIsSeeding] = useState(false);
    const [isClearing, setIsClearing] = useState(false);
    const [confirmClearOpen, setConfirmClearOpen] = useState(false);

    const exportTemplate = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Not authenticated");
            const { data: profile } = await supabase.from("profiles").select("institution_id").eq("id", user.id).single();
            const exportInstId = profile?.institution_id;
            if (!exportInstId) throw new Error("No institution found.");
            const { data: inst } = await supabase.from("institutions").select("*").eq("id", exportInstId).single();
            const { data: rooms } = await supabase.from("rooms").select("*").eq("institution_id", exportInstId);
            const lunchMap: Record<string, number> = {};
            const rawLunch = inst?.lunch_slot;
            if (rawLunch && typeof rawLunch === "object" && !Array.isArray(rawLunch)) {
                (inst?.days_active || []).forEach((d: string) => {
                    const val = (rawLunch as Record<string, unknown>)[d];
                    lunchMap[d] = typeof val === "number" ? val : 13;
                });
            } else {
                const defaultLunch = typeof rawLunch === "number" ? rawLunch : 13;
                (inst?.days_active || []).forEach((d: string) => { lunchMap[d] = defaultLunch; });
            }
            const dynamicPayload = {
                college_settings: {
                    days_active: inst?.days_active || [],
                    time_slots: inst?.time_slots || [],
                    lunch_slot: lunchMap,
                    group_sizes: (inst?.group_sizes && typeof inst.group_sizes === "object" && !Array.isArray(inst.group_sizes)) ? inst.group_sizes : {},
                    solver_preferences: (inst?.solver_preferences && typeof inst.solver_preferences === "object" && !Array.isArray(inst.solver_preferences)) ? inst.solver_preferences : {},
                    custom_rules: [],
                },
                rooms_config: { rooms: rooms?.map(r => ({ id: r.name, type: r.type, capacity: r.capacity, tags: r.tags })) || [] },
                faculty: [],
            };
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(dynamicPayload, null, 2));
            const a = document.createElement('a');
            a.setAttribute("href", dataStr);
            a.setAttribute("download", `ShiftSync_Template_${new Date().toISOString().split('T')[0]}.json`);
            a.click();
        } catch (error: unknown) {
            toast.error((error instanceof Error ? error.message : "") || "Export failed.");
        }
    };

    const clearDatabase = async () => {
        setIsClearing(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Authentication missing. Please log in.");

            const { data: profile, error: pErr } = await supabase.from("profiles").select("institution_id").eq("id", user.id).maybeSingle();
            if (pErr) throw pErr;
            const instId = profile?.institution_id;

            if (instId) {
                const { error: wErr } = await supabase.from("workloads").delete().eq("institution_id", instId);
                if (wErr) throw wErr;
                const { error: fErr } = await supabase.from("faculty_settings").delete().eq("institution_id", instId);
                if (fErr) throw fErr;
                const { error: rErr } = await supabase.from("rooms").delete().eq("institution_id", instId);
                if (rErr) throw rErr;
            }

            toast.success("Database cleared successfully", { description: "All testing records have been erased." });
            setConfirmClearOpen(false);
            void fetchDashboardStats();
        } catch (err: unknown) {
            console.error("Clearing Error:", err);
            toast.error("Clearing failed", { description: (err instanceof Error ? err.message : "") || "Unknown error" });
        } finally {
            setIsClearing(false);
        }
    };

    const seedDatabase = async () => {
        const DemoPayloadSchema = z.object({
            college_settings: z.object({
                days_active: z.array(z.string()).min(1),
                time_slots: z.array(z.number().int()).min(1),
                lunch_slot: z.union([z.number().int(), z.record(z.string(), z.number().int())]),
                max_continuous_lectures: z.number().int().positive().optional(),
            }),
            rooms_config: z.object({
                rooms: z.array(z.object({
                    id: z.string().min(1),
                    type: z.string().min(1),
                    capacity: z.number().int().positive(),
                    tags: z.array(z.string()).optional(),
                })),
            }),
            faculty: z.array(z.object({
                id: z.string().min(1),
                name: z.string().optional(),
                max_load_hrs: z.number().int().positive(),
                max_continuous_hrs: z.number().int().positive().optional(),
                shift: z.array(z.number().int()).min(1),
                blocked_slots: z.array(z.object({ day: z.string(), time: z.number().int() })).optional(),
                class_teacher_for: z.string().nullable().optional(),
                workload: z.array(z.object({
                    subject: z.string().min(1),
                    type: z.string().min(1),
                    target_groups: z.array(z.string()),
                    hours: z.number().int().positive(),
                    consecutive_hours: z.number().int().positive(),
                    required_tags: z.array(z.string()).optional(),
                    is_online: z.boolean().optional(),
                })),
            })),
        });

        setIsSeeding(true);
        try {
            let parsedRaw: unknown;
            try {
                parsedRaw = JSON.parse(jsonPayload);
            } catch {
                throw new Error("Invalid JSON syntax. Please check your payload.");
            }
            const parsed = DemoPayloadSchema.safeParse(parsedRaw);
            if (!parsed.success) {
                throw new Error(`Invalid seed payload: ${parsed.error.issues[0]?.message ?? "schema mismatch"}`);
            }
            const payload = parsed.data;

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Authentication missing. Please log in.");

            const profileId = user.id;
            const { data: profile, error: pErr } = await supabase.from("profiles").select("id, institution_id").eq("id", profileId).maybeSingle();
            if (pErr) throw pErr;
            let instId = profile?.institution_id;

            // 1. Institutions (Update or bootstrap via RPC)
            if (instId) {
                const { error: uErr } = await supabase.from("institutions").update({
                    name: "ShiftSync Demo College",
                    days_active: payload.college_settings.days_active,
                    time_slots: payload.college_settings.time_slots,
                    lunch_slot: payload.college_settings.lunch_slot,
                    max_continuous_lectures: payload.college_settings.max_continuous_lectures ?? 3,
                }).eq("id", instId);
                if (uErr) throw uErr;
            } else {
                const { data: rpcInstId, error: rpcErr } = await supabase.rpc("bootstrap_institution_admin", {
                    p_name: "ShiftSync Demo College",
                    p_days_active: payload.college_settings.days_active,
                    p_time_slots: payload.college_settings.time_slots,
                    p_lunch_slot: typeof payload.college_settings.lunch_slot === "number"
                        ? Object.fromEntries(payload.college_settings.days_active.map((d) => [d, payload.college_settings.lunch_slot]))
                        : payload.college_settings.lunch_slot,
                });
                if (rpcErr || !rpcInstId) throw new Error(rpcErr?.message ?? "Failed to create institution.");
                instId = rpcInstId as string;
            }

            // Deduplicate against existing active rooms & faculty to avoid duplicate seeding
            const [{ data: existingRooms, error: erErr }, { data: existingFac, error: efErr }] = await Promise.all([
                supabase.from("rooms").select("name").eq("institution_id", instId).eq("is_archived", false),
                supabase.from("faculty_settings").select("name").eq("institution_id", instId).eq("is_archived", false),
            ]);
            if (erErr) throw erErr;
            if (efErr) throw efErr;

            const existingRoomNames = new Set((existingRooms ?? []).map((r) => String(r.name).toLowerCase()));
            const existingFacNames = new Set((existingFac ?? []).map((f) => String(f.name ?? "").toLowerCase()));

            // 2. Rooms (skip existing names)
            const newRooms = payload.rooms_config.rooms
                .filter((r) => !existingRoomNames.has(r.id.toLowerCase()))
                .map((r) => ({
                    institution_id: instId,
                    name: r.id,
                    type: r.type,
                    capacity: r.capacity,
                    tags: r.tags ?? [],
                    is_archived: false,
                }));
            if (newRooms.length > 0) {
                const { error: roomInsErr } = await supabase.from("rooms").insert(newRooms);
                if (roomInsErr) throw roomInsErr;
            }

            // 3. Faculty Settings & 4. Workloads (skip existing faculty names)
            let addedFac = 0;
            let addedWorkloads = 0;
            for (const f of payload.faculty) {
                const facName = f.name || `Faculty ${f.id}`;
                if (existingFacNames.has(facName.toLowerCase())) continue;

                const { data: facData, error: facErr } = await supabase
                    .from("faculty_settings")
                    .insert({
                        institution_id: instId,
                        profile_id: null,
                        name: facName,
                        faculty_csv_id: f.id,
                        max_load_hrs: f.max_load_hrs,
                        max_continuous_hrs: f.max_continuous_hrs ?? 3,
                        shift_hours: f.shift,
                        blocked_slots: f.blocked_slots ?? [],
                        class_teacher_for: f.class_teacher_for ?? null,
                        is_archived: false,
                    })
                    .select("id")
                    .single();
                if (facErr) throw facErr;
                addedFac++;

                if (f.workload.length > 0) {
                    const workloadRows = f.workload.map((w) => ({
                        institution_id: instId,
                        faculty_id: facData.id,
                        subject_code: w.subject,
                        type: w.type,
                        target_groups: w.target_groups,
                        weekly_hours: w.hours,
                        consecutive_hours: w.consecutive_hours,
                        required_tags: w.required_tags ?? [],
                        is_online: w.is_online ?? false,
                    }));
                    const { error: wInsErr } = await supabase.from("workloads").insert(workloadRows);
                    if (wInsErr) throw wInsErr;
                    addedWorkloads += workloadRows.length;
                }
            }

            toast.success("Data seeded successfully", {
                description: `Added ${newRooms.length} room(s), ${addedFac} faculty, and ${addedWorkloads} workload(s).`,
            });
            void fetchDashboardStats();
        } catch (err: unknown) {
            console.error("Seeding Error:", err);
            toast.error("Seeding failed", { description: (err instanceof Error ? err.message : "") || "Unknown error" });
        } finally {
            setIsSeeding(false);
        }
    };

    const startGeneration = async () => {
        if (!isDbReady) {
            toast.error("Cannot generate timetable", { description: "Your database is empty! Add at least 1 Room and 1 Faculty member to continue." });
            return;
        }
        let payloadToUse = currentPayload;
        if (!payloadToUse && instId) {
            payloadToUse = await buildDynamicPayload(instId);
            if (payloadToUse) setCurrentPayload(payloadToUse);
        }
        if (!payloadToUse) {
            toast.error("Cannot generate timetable", { description: "Unable to build solver payload from your database. Check institution settings and try again." });
            return;
        }
        // Warn but do NOT block — ghost-room layer will handle overflows
        if (readiness && !readiness.ready && readiness.critical?.length > 0) {
            toast.warning("Generating with issues detected", {
                description: `${readiness.critical.length} critical constraint(s) found. Ghost-room fallback will handle unresolvable slots. Review after generation.`,
                duration: 6000,
            });
        }
        setLiveLogs([]);
        setIsLiveStreaming(true);
        setIsSolverModalOpen(true);
    };

    if (!isMounted) {
        return (
            <div className="flex h-[60vh] w-full items-center justify-center">
                <div className="text-muted-foreground flex items-center gap-2 text-sm">
                    <Loader2 className="size-4 animate-spin" />
                    Loading workspace...
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">

            {/* Page Header */}
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
                    <p className="text-muted-foreground mt-0.5 text-sm">
                        Manage institutional data and trigger timetable generation.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button onClick={exportTemplate} variant="outline" size="sm">
                        <Download className="mr-1.5 size-3.5" />
                        Export JSON
                    </Button>
                    <Button
                        onClick={() => setConfirmClearOpen(true)}
                        disabled={isSeeding || isClearing}
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
                    >
                        {isClearing ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <AlertOctagon className="mr-1.5 size-3.5" />}
                        {isClearing ? "Clearing..." : "Clear Data"}
                    </Button>
                </div>
            </div>

            <AlertDialog open={confirmClearOpen} onOpenChange={(o) => { if (!isClearing) setConfirmClearOpen(o); }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="text-destructive size-5" />
                            Clear Institution Data?
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            This permanently deletes all workloads, faculty records, and rooms for this institution (active and archived). Generated history is preserved, and this action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isClearing}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            disabled={isClearing}
                            onClick={(e) => {
                                e.preventDefault();
                                void clearDatabase();
                            }}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {isClearing && <Loader2 className="mr-2 size-4 animate-spin" />}
                            Permanently Clear All Data
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* KPI Cards (Studio Admin MetricCards pattern) */}
            <div className="*:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:shadow-xs sm:grid-cols-2 xl:grid-cols-4">
                {stats.map((stat) => {
                    const numVal = typeof stat.value === "number" ? stat.value : parseFloat(String(stat.value));
                    const isPercent = String(stat.value).includes("%");
                    const badgeLabel = isPercent
                        ? numVal > 100
                            ? "Over capacity"
                            : numVal > 85
                                ? "High load"
                                : "Healthy"
                        : numVal === 0
                            ? "Not configured"
                            : "Configured";
                    const badgeVariant =
                        stat.tone === "destructive"
                            ? "destructive"
                            : stat.tone === "warning"
                                ? "outline"
                                : "secondary";
                    const Icon = stat.icon;

                    return (
                        <Card key={stat.name} className="gap-3 py-5">
                            <CardHeader className="gap-2 pb-0">
                                <div className="flex items-center justify-between">
                                    <div className="bg-muted text-muted-foreground flex size-7 items-center justify-center rounded-lg border">
                                        <Icon className="size-4" />
                                    </div>
                                    <Badge variant={badgeVariant} className="gap-1 text-[11px] font-medium">
                                        {stat.tone === "destructive" || stat.tone === "warning" ? (
                                            <AlertTriangle className="size-3" />
                                        ) : (
                                            <CheckCircle2 className="size-3" />
                                        )}
                                        {badgeLabel}
                                    </Badge>
                                </div>
                                <CardDescription>{stat.name}</CardDescription>
                            </CardHeader>
                            <CardContent className="flex flex-col gap-1.5">
                                <div className="text-3xl leading-none font-medium tracking-tight tabular-nums">
                                    {stat.value}
                                </div>
                                {stat.sub && (
                                    <p className="text-muted-foreground text-xs">{stat.sub}</p>
                                )}
                                {stat.scheduledPct !== undefined && (
                                    <div className="mt-1 space-y-1">
                                        <div className="text-muted-foreground flex justify-between text-[11px] tabular-nums">
                                            <span>Scheduled</span>
                                            <span>{stat.scheduledPct}%</span>
                                        </div>
                                        <Progress value={stat.scheduledPct} className="h-1.5" />
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    );
                })}
            </div>

            {/* Last-Generation Summary Strip */}
            {lastGenSummary && (
                <div className="bg-card flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 shadow-xs">
                    <Badge
                        variant={
                            lastGenSummary.status === "success"
                                ? "secondary"
                                : lastGenSummary.status === "success_with_overflow"
                                    ? "outline"
                                    : "destructive"
                        }
                        className="gap-1"
                    >
                        {lastGenSummary.status === "success" ? (
                            <>
                                <CheckCircle2 className="size-3" />
                                Success
                            </>
                        ) : lastGenSummary.status === "success_with_overflow" ? (
                            <>
                                <AlertTriangle className="size-3" />
                                Overflow
                            </>
                        ) : (
                            <>
                                <XCircle className="size-3" />
                                Failed
                            </>
                        )}
                    </Badge>
                    {lastGenSummary.score != null && (
                        <div className="flex items-center gap-2">
                            <Progress value={lastGenSummary.score} className="h-1.5 w-24" />
                            <span className="text-xs font-medium tabular-nums">
                                {lastGenSummary.score}/100
                            </span>
                        </div>
                    )}
                    <span className="text-muted-foreground text-xs tabular-nums">
                        {lastGenSummary.slots} slots scheduled
                    </span>
                    <span className="text-muted-foreground ml-auto text-xs tabular-nums">
                        {lastGenSummary.date}
                    </span>
                    <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => router.push("/dashboard/history")}
                    >
                        View History
                        <ChevronRight className="ml-1 size-3" />
                    </Button>
                </div>
            )}

            {/* Solver Engine Card */}
            <Card className="shadow-xs">
                <CardHeader className="pb-4">
                    <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-lg">
                                <BarChart3 className="size-4" />
                            </div>
                            <div>
                                <CardTitle className="text-base font-semibold tracking-tight">
                                    Solver Engine
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Generate a collision-free timetable conforming to all constraints.
                                </CardDescription>
                            </div>
                        </div>
                        <Button
                            variant="outline"
                            size="icon"
                            className="size-8 shrink-0"
                            onClick={fetchDashboardStats}
                            aria-label="Re-run pre-flight checks"
                            title="Re-run pre-flight checks"
                        >
                            <RefreshCcw className="size-3.5" />
                        </Button>
                    </div>

                    {/* Pre-flight readiness panel */}
                    <div className="mt-3">
                        {readiness ? (
                            <div
                                className={`rounded-lg border p-3.5 ${
                                    readiness.ready
                                        ? "bg-muted/40 border-border"
                                        : "border-destructive/30 bg-destructive/5"
                                }`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="bg-background flex size-7 shrink-0 items-center justify-center rounded-full border">
                                        {readiness.ready ? (
                                            <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                                        ) : (
                                            <AlertCircle className="text-destructive size-4" />
                                        )}
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-1.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-sm font-medium">
                                                {readiness.ready
                                                    ? "Pre-Flight Checks Passed"
                                                    : `${readiness.total_issues} issue(s) detected`}
                                            </p>
                                            <span className="text-muted-foreground text-xs font-medium tabular-nums">
                                                {readiness.score}/100
                                            </span>
                                        </div>
                                        <Progress value={readiness.score} className="h-1.5" />
                                    </div>
                                </div>

                                {!readiness.ready && readiness.critical && readiness.critical.length > 0 && (
                                    <div className="mt-3 space-y-1.5">
                                        {readiness.critical.map((iss, i: number) => (
                                            <div
                                                key={i}
                                                className="bg-background flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2"
                                            >
                                                <p className="text-xs leading-snug">
                                                    <span className="text-destructive mr-1.5 font-mono font-medium">
                                                        [{iss.constraint}]
                                                    </span>
                                                    {iss.message}
                                                </p>
                                                {iss.tab_hint && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="h-6 px-2 text-[11px]"
                                                        onClick={() => {
                                                            const m: Record<string, string> = { rooms: "rooms", faculty: "faculty", workloads: "workloads", global: "global" };
                                                            if (iss.tab_hint && m[iss.tab_hint]) {
                                                                setActiveTab(m[iss.tab_hint]);
                                                                document.getElementById("data-ingestion-card")?.scrollIntoView({ behavior: "smooth" });
                                                            } else router.push("/dashboard/manage");
                                                        }}
                                                    >
                                                        Fix
                                                        <ChevronRight className="ml-0.5 size-3" />
                                                    </Button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="bg-muted/30 flex items-center gap-2.5 rounded-lg border p-3">
                                <Loader2 className="text-muted-foreground size-4 animate-spin shrink-0" />
                                <span className="text-muted-foreground text-sm">Running pre-flight diagnostics...</span>
                            </div>
                        )}
                    </div>
                </CardHeader>

                <CardContent className="space-y-4">
                    <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                        <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                            <span className="inline-flex items-center gap-1.5">
                                <Clock className="size-3.5" />
                                Solving time varies with dataset size
                            </span>
                            <span>Pinned slots stay fixed on shuffle</span>
                        </div>
                        <Button
                            onClick={startGeneration}
                            disabled={!isDbReady}
                            size="lg"
                            className="w-full sm:w-auto"
                        >
                            <Play className="mr-2 size-4" />
                            {isDbReady ? "Generate Timetable" : "Setup Required"}
                        </Button>
                    </div>

                    {/* Smart Suggestions */}
                    {readiness && readiness.warnings && readiness.warnings.length > 0 && (
                        <div className="bg-muted/20 overflow-hidden rounded-lg border">
                            <div className="bg-muted/40 flex items-center gap-2 border-b px-3 py-2">
                                <Lightbulb className="text-muted-foreground size-3.5" />
                                <p className="text-xs font-medium">Suggestions</p>
                                <Badge variant="secondary" className="ml-auto h-5 px-1.5 text-[10px] tabular-nums">
                                    {readiness.warnings.length}
                                </Badge>
                            </div>
                            <div className="divide-y">
                                {readiness.warnings.slice(0, 4).map((w, i: number) => (
                                    <div key={i} className="flex items-start gap-2.5 px-3 py-2 text-xs">
                                        <ChevronRight className="text-muted-foreground mt-0.5 size-3 shrink-0" />
                                        <span className="flex-1 leading-snug">{w.message ?? JSON.stringify(w)}</span>
                                        {w.tab_hint && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-6 px-2 text-[11px]"
                                                onClick={() => {
                                                    const m: Record<string, string> = { rooms: "rooms", faculty: "faculty", workloads: "workloads", global: "global" };
                                                    if (w.tab_hint && m[w.tab_hint]) {
                                                        setActiveTab(m[w.tab_hint]);
                                                        document.getElementById("data-ingestion-card")?.scrollIntoView({ behavior: "smooth" });
                                                    } else router.push("/dashboard/manage");
                                                }}
                                            >
                                                Fix
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <p className="text-muted-foreground border-t px-3 py-1.5 text-[11px]">
                                Ghost-room fallback handles unresolvable slots automatically.
                            </p>
                        </div>
                    )}

                    {/* Inline Live / Last Log Panel */}
                    {(isLiveStreaming || lastRunLogs.length > 0) && (
                        <div className="overflow-hidden rounded-lg border bg-zinc-950">
                            <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3.5 py-2">
                                <div className="flex items-center gap-2">
                                    <span className="font-mono text-[10px] tracking-wider text-zinc-400 uppercase">
                                        {isLiveStreaming ? "Live Engine Feed" : "Last Engine Trace"}
                                    </span>
                                    {isLiveStreaming && (
                                        <Badge variant="outline" className="h-4 border-emerald-500/40 px-1.5 font-mono text-[10px] text-emerald-400">
                                            SOLVING
                                        </Badge>
                                    )}
                                    {!isLiveStreaming && lastRunScore !== null && (
                                        <Badge variant="secondary" className="h-4 px-1.5 font-mono text-[10px] tabular-nums">
                                            Score {lastRunScore}/100
                                        </Badge>
                                    )}
                                </div>
                                {!isLiveStreaming && (
                                    <span className="font-mono text-[10px] text-zinc-500">{lastGenerationDate}</span>
                                )}
                            </div>

                            <div className="max-h-36 space-y-0.5 overflow-y-auto p-3 font-mono text-[11px] text-zinc-400">
                                {(isLiveStreaming ? liveLogs : (showAllLogs ? lastRunLogs : lastRunLogs.slice(-5))).map((line, i) => (
                                    <div
                                        key={i}
                                        className={`leading-relaxed ${
                                            line.includes("[ERROR]") || line.includes("FATAL")
                                                ? "text-red-400"
                                                : line.includes("[SUCCESS]") || line.includes("OPTIMAL")
                                                    ? "text-emerald-400"
                                                    : line.includes("[STEP")
                                                        ? "font-medium text-zinc-200"
                                                        : "text-zinc-400"
                                        }`}
                                    >
                                        {line}
                                    </div>
                                ))}
                                <div ref={liveLogsEndRef} />
                            </div>

                            {!isLiveStreaming && lastRunLogs.length > 5 && (
                                <button
                                    type="button"
                                    onClick={() => setShowAllLogs((p) => !p)}
                                    className="w-full border-t border-zinc-800 py-1.5 font-mono text-[10px] text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-200"
                                >
                                    {showAllLogs ? "Collapse trace" : `Show all ${lastRunLogs.length} lines`}
                                </button>
                            )}

                            {!isLiveStreaming && lastRunLogs.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => router.push("/dashboard/history")}
                                    className="flex w-full items-center justify-center gap-1.5 border-t border-zinc-800 py-1.5 font-mono text-[10px] text-zinc-300 transition-colors hover:bg-zinc-900"
                                >
                                    <ScrollText className="size-3" />
                                    View Full Logs in Generation History
                                    <ChevronRight className="size-3" />
                                </button>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Constraint Templates */}
            {instId && (
                <TemplateManager
                    institutionId={instId}
                    onTemplateLoaded={() => fetchDashboardStats()}
                />
            )}

            <div className="w-full pb-8">
                <Card id="data-ingestion-card" className="shadow-xs">
                    <CardHeader>
                        <CardTitle className="text-base font-semibold tracking-tight">
                            Master Data Ingestion
                        </CardTitle>
                        <CardDescription>
                            Upload or modify institutional constraints and capacities.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                            <TabsList className="mb-5 flex h-auto w-full flex-nowrap gap-1 overflow-x-auto p-1 whitespace-nowrap">
                                {[
                                    { value: "global", icon: Settings, label: "Global Settings" },
                                    { value: "csv", icon: UploadCloud, label: "Upload CSV" },
                                    { value: "rooms", icon: Building, label: "Rooms" },
                                    { value: "faculty", icon: Users, label: "Faculty" },
                                    { value: "workloads", icon: BookOpen, label: "Workloads" },
                                    { value: "demo_data", icon: FlaskConical, label: "Demo Environment" },
                                ].map((tab) => {
                                    const Icon = tab.icon;
                                    return (
                                        <TabsTrigger
                                            key={tab.value}
                                            value={tab.value}
                                            className="flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
                                        >
                                            <Icon className="size-3.5" />
                                            <span>{tab.label}</span>
                                        </TabsTrigger>
                                    );
                                })}
                            </TabsList>

                            <TabsContent value="global" className="mt-0">
                                <div className="min-h-[420px]">
                                    <InstitutionForm onSuccess={() => { toast.success("Global constraints saved!"); fetchDashboardStats(); }} />
                                </div>
                            </TabsContent>

                            <TabsContent value="csv" className="mt-0">
                                <div className="min-h-[420px]">
                                    <CsvUploadManager onSuccess={() => fetchDashboardStats()} />
                                </div>
                            </TabsContent>

                            <TabsContent value="rooms" className="mt-0">
                                <div className="min-h-[420px]">
                                    <SpreadsheetEditor type="rooms" onSuccess={() => { toast.success("Room added!"); fetchDashboardStats(); }}>
                                        <RoomForm onSuccess={() => { toast.success("Room added!"); fetchDashboardStats(); }} />
                                    </SpreadsheetEditor>
                                </div>
                            </TabsContent>

                            <TabsContent value="faculty" className="mt-0">
                                <div className="min-h-[420px]">
                                    <SpreadsheetEditor type="faculty" onSuccess={() => { toast.success("Faculty saved!"); fetchDashboardStats(); }}>
                                        <FacultyForm onSuccess={() => { toast.success("Faculty settings saved!"); fetchDashboardStats(); }} />
                                    </SpreadsheetEditor>
                                </div>
                            </TabsContent>

                            <TabsContent value="workloads" className="mt-0">
                                <div className="min-h-[420px]">
                                    <SpreadsheetEditor type="workloads" onSuccess={() => { toast.success("Workload saved!"); fetchDashboardStats(); }}>
                                        <WorkloadForm onSuccess={() => { toast.success("Workload mapped successfully!"); fetchDashboardStats(); }} />
                                    </SpreadsheetEditor>
                                </div>
                            </TabsContent>

                            <TabsContent value="demo_data" className="mt-0">
                                <div className="bg-muted/20 flex min-h-[420px] flex-col gap-4 rounded-lg border p-5">
                                    <div className="flex items-start gap-3">
                                        <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-lg border">
                                            <FlaskConical className="text-muted-foreground size-4" />
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-semibold">Demo Environment</h3>
                                            <p className="text-muted-foreground mt-0.5 text-xs">
                                                Select a preset scenario, click <span className="text-foreground font-medium">Save to Database</span>, then run <span className="text-foreground font-medium">Generate Timetable</span> above.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                        {DEMO_PRESETS.map((p, i) => (
                                            <button
                                                key={i}
                                                type="button"
                                                onClick={() => { setSelectedPreset(i); setJsonPayload(JSON.stringify(p.json, null, 2)); }}
                                                className={`rounded-lg border p-3 text-left text-xs font-medium transition-colors ${
                                                    selectedPreset === i
                                                        ? "border-primary bg-primary/5 text-foreground"
                                                        : "bg-background text-muted-foreground hover:text-foreground hover:bg-muted/50"
                                                }`}
                                            >
                                                {p.label}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="bg-background text-muted-foreground rounded-lg border px-3 py-2 text-xs">
                                        {DEMO_PRESETS[selectedPreset].description}
                                    </div>

                                    <Textarea
                                        value={jsonPayload}
                                        onChange={(e) => setJsonPayload(e.target.value)}
                                        className="min-h-[200px] flex-1 resize-y font-mono text-xs"
                                        spellCheck={false}
                                    />

                                    <div className="flex gap-2">
                                        <Button
                                            onClick={seedDatabase}
                                            disabled={isSeeding || isClearing}
                                            className="flex-1"
                                        >
                                            {isSeeding ? (
                                                <>
                                                    <Loader2 className="mr-2 size-4 animate-spin" />
                                                    Importing...
                                                </>
                                            ) : (
                                                <>
                                                    <Database className="mr-2 size-4" />
                                                    Save to Database
                                                </>
                                            )}
                                        </Button>
                                        <Button
                                            onClick={() => setConfirmClearOpen(true)}
                                            disabled={isSeeding || isClearing}
                                            variant="outline"
                                            size="icon"
                                            aria-label="Clear institution data"
                                            className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
                                        >
                                            {isClearing ? <Loader2 className="size-4 animate-spin" /> : <AlertOctagon className="size-4" />}
                                        </Button>
                                    </div>
                                </div>
                            </TabsContent>
                        </Tabs>
                    </CardContent>
                </Card>
            </div>


            <SolverConsoleModal 
                isOpen={isSolverModalOpen} 
                onClose={() => { setIsSolverModalOpen(false); setIsLiveStreaming(false); fetchDashboardStats(); }} 
                payload={currentPayload} 
                onRoutingRequest={(tab) => {
                    setIsSolverModalOpen(false);
                    const tabMap: Record<string, string> = {
                        rooms: "rooms",
                        faculty: "faculty",
                        workloads: "workloads",
                        global: "global",
                    };
                    const mapped = tabMap[tab.toLowerCase()];
                    if (mapped) {
                        setActiveTab(mapped);
                        document.getElementById("data-ingestion-card")?.scrollIntoView({ behavior: "smooth" });
                    } else {
                        router.push("/dashboard/manage");
                    }
                }}
                onLiveLog={(line) => {
                    setLiveLogs(prev => [...prev, line]);
                    // Auto-scroll inline panel
                    setTimeout(() => liveLogsEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
                }}
                onLogsComplete={(logs, score) => {
                    setLastRunLogs(logs);
                    setLastRunScore(score);
                    setShowAllLogs(false);
                    setIsLiveStreaming(false); // switch panel from live → last trace
                    setLastGenerationDate(new Date().toLocaleString());
                }}
                onSuccess={() => {
                    // Clear stale timetable cache so timetable page shows fresh result
                    try { Object.keys(sessionStorage).filter(k => k.startsWith("tt_cache_")).forEach(k => sessionStorage.removeItem(k)); } catch { /* SSR guard */ }
                    fetchDashboardStats();
                    router.push("/dashboard/timetable");
                }}
            />
        </div>
    );
}

