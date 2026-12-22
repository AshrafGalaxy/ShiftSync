"use client";
import { toast } from "sonner";

import { useState, useEffect, useRef, useCallback } from "react";
import { Plus, Loader2, Server, Info, Sun, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/utils/supabase/client";

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

interface FacultyRow {
    id: string;
    name: string;
    faculty_csv_id?: string | null;
    max_load_hrs?: number;
    max_continuous_hrs?: number;
    shift_hours?: number[];
    blocked_slots?: Array<{ day: string; time: number }>;
    class_teacher_for?: string | null;
}

export default function FacultyForm({ onSuccess }: { onSuccess: () => void }) {
    const [name, setName] = useState("");
    const [facultyCsvId, setFacultyCsvId] = useState("");
    const [maxHours, setMaxHours] = useState("");
    const [maxContinuousHours, setMaxContinuousHours] = useState("3");
    const [classTeacher, setClassTeacher] = useState("");
    const [shiftHours, setShiftHours] = useState<Set<number>>(new Set([8, 9, 10, 11, 12, 13, 14, 15]));
    const [blockedSlots, setBlockedSlots] = useState<{ day: string; time: number }[]>([]);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [institutionId, setInstitutionId] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [existingFaculty, setExistingFaculty] = useState<FacultyRow[]>([]);
    const [autoSaved, setAutoSaved] = useState(false);
    const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const supabase = useRef(createClient()).current;

    const fetchFaculty = useCallback(async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data: profile } = await supabase
            .from("profiles")
            .select("institution_id")
            .eq("id", user.id)
            .single();
        if (!profile?.institution_id) return;
        setInstitutionId(profile.institution_id);
        const { data, error } = await supabase
            .from("faculty_settings")
            .select("id, name, faculty_csv_id, max_load_hrs, max_continuous_hrs, shift_hours, blocked_slots, class_teacher_for")
            .eq("institution_id", profile.institution_id)
            .eq("is_archived", false)
            .order("created_at", { ascending: false });
        if (error) {
            toast.error("Failed to load faculty", { description: error.message });
            return;
        }
        if (data) setExistingFaculty(data as FacultyRow[]);
    }, [supabase]);

    useEffect(() => {
        const timer = setTimeout(() => { void fetchFaculty(); }, 0);
        return () => {
            clearTimeout(timer);
            if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
        };
    }, [fetchFaculty]);

    const autoSaveBlocked = async (newBlocked: { day: string; time: number }[]) => {
        if (!editingId || !institutionId) return;
        const { error } = await supabase
            .from("faculty_settings")
            .update({ blocked_slots: newBlocked })
            .eq("id", editingId)
            .eq("institution_id", institutionId);
        if (error) {
            toast.error("Auto-save failed", { description: error.message });
            return;
        }
        setAutoSaved(true);
        if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
        autoSaveTimer.current = setTimeout(() => setAutoSaved(false), 1800);
    };

    const toggleShiftHour = (hour: number) => {
        setShiftHours(prev => {
            const next = new Set(prev);
            if (next.has(hour)) next.delete(hour);
            else next.add(hour);
            return next;
        });
    };

    const toggleBlocked = (day: string, time: number) => {
        const isBlocked = blockedSlots.some(s => s.day === day && s.time === time);
        const newBlocked = isBlocked
            ? blockedSlots.filter(s => !(s.day === day && s.time === time))
            : [...blockedSlots, { day, time }];
        setBlockedSlots(newBlocked);
        if (editingId) {
            void autoSaveBlocked(newBlocked);
        }
    };

    const startEditing = (fac: FacultyRow) => {
        setEditingId(fac.id);
        setName(fac.name);
        setFacultyCsvId(fac.faculty_csv_id ?? "");
        setMaxHours(String(fac.max_load_hrs ?? 16));
        setMaxContinuousHours(String(fac.max_continuous_hrs ?? 3));
        setClassTeacher(fac.class_teacher_for ?? "");
        setShiftHours(new Set(fac.shift_hours ?? [8, 9, 10, 11, 12, 13, 14, 15]));
        setBlockedSlots(fac.blocked_slots ?? []);
    };

    const resetForm = () => {
        setEditingId(null);
        setName("");
        setFacultyCsvId("");
        setMaxHours("");
        setMaxContinuousHours("3");
        setClassTeacher("");
        setBlockedSlots([]);
        setShiftHours(new Set([8, 9, 10, 11, 12, 13, 14, 15]));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const trimmedName = name.trim();
            if (!trimmedName) throw new Error("Faculty name is required.");
            const parsedMax = parseInt(maxHours, 10);
            const parsedCont = parseInt(maxContinuousHours, 10);
            if (!Number.isFinite(parsedMax) || parsedMax <= 0) throw new Error("Max weekly load must be > 0.");
            if (!Number.isFinite(parsedCont) || parsedCont <= 0) throw new Error("Max continuous hours must be > 0.");
            if (parsedCont > parsedMax) throw new Error("Continuous limit cannot exceed max weekly load.");

            let instId = institutionId;
            if (!instId) {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) throw new Error("Not logged in");
                const { data: profile } = await supabase
                    .from("profiles")
                    .select("institution_id")
                    .eq("id", user.id)
                    .single();
                instId = profile?.institution_id ?? null;
            }
            if (!instId) {
                throw new Error("Missing Global Settings. Please complete Step 1 (Global Settings tab) first.");
            }

            const payload = {
                name: trimmedName,
                faculty_csv_id: facultyCsvId.trim() || null,
                max_load_hrs: parsedMax,
                max_continuous_hrs: parsedCont,
                shift_hours: Array.from(shiftHours).sort((a, b) => a - b),
                blocked_slots: blockedSlots,
                class_teacher_for: classTeacher.trim() || null,
            };

            if (editingId) {
                const { error } = await supabase
                    .from("faculty_settings")
                    .update(payload)
                    .eq("id", editingId)
                    .eq("institution_id", instId);
                if (error) throw error;
                toast.success("Faculty configuration updated");
            } else {
                const { error } = await supabase.from("faculty_settings").insert({
                    institution_id: instId,
                    profile_id: null,
                    is_archived: false,
                    ...payload,
                });
                if (error) throw error;
                toast.success("Faculty member saved");
            }

            resetForm();
            await fetchFaculty();
            onSuccess();
        } catch (err: unknown) {
            toast.error("Save failed", { description: err instanceof Error ? err.message : "Unknown error" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-5 max-w-xl mx-auto border border-slate-200 dark:border-slate-800 p-6 rounded-xl bg-slate-50 dark:bg-slate-900/50">
            <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 p-4 rounded-lg flex gap-3 text-sm text-blue-800 dark:text-blue-200">
                <Info className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                    <strong>Faculty Constraints Guide:</strong> Paint shift hours in <span className="text-blue-600 font-semibold">blue</span> below, then mark unavailable slots in <span className="text-red-500 font-semibold">red</span>. Blocked slots auto-save only when editing an existing faculty member.
                </div>
            </div>

            <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                    {editingId ? "Edit Faculty Rules" : "Add Faculty Member"}
                </h3>
                {editingId && (
                    <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
                        Cancel Edit
                    </Button>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="fac-name">Faculty Name</Label>
                    <Input id="fac-name" required placeholder="e.g. Dr. R. Kulkarni" value={name} onChange={e => setName(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="fac-code">Faculty Code / CSV ID (Optional)</Label>
                    <Input id="fac-code" placeholder="e.g. F001" value={facultyCsvId} onChange={e => setFacultyCsvId(e.target.value)} />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="fac-max-load">Maximum Weekly Load (hrs)</Label>
                    <Input id="fac-max-load" required type="number" min="1" max="40" placeholder="16" value={maxHours} onChange={e => setMaxHours(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="fac-max-cont">Consecutive Burnout Limit (hrs)</Label>
                    <Input id="fac-max-cont" required type="number" min="1" max="8" placeholder="3" value={maxContinuousHours} onChange={e => setMaxContinuousHours(e.target.value)} />
                </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor="fac-class-teacher">Class Teacher For (Optional)</Label>
                <Input id="fac-class-teacher" placeholder="e.g. SY-CSDS-A" value={classTeacher} onChange={e => setClassTeacher(e.target.value)} />
            </div>

            <div className="space-y-2">
                <Label className="flex items-center gap-2">
                    <Sun className="w-4 h-4 text-blue-500" />
                    <span>Shift Hours</span>
                    <span className="text-xs text-slate-500 font-normal ml-auto">Click hours to mark as <span className="text-blue-600 font-semibold">On-Shift</span></span>
                </Label>
                <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 overflow-x-auto">
                    <div className="flex gap-1.5 min-w-max">
                        {HOURS.map(hour => {
                            const active = shiftHours.has(hour);
                            return (
                                <button
                                    type="button"
                                    key={hour}
                                    aria-pressed={active}
                                    onClick={() => toggleShiftHour(hour)}
                                    className={`flex flex-col items-center gap-1 px-3 py-2 rounded-lg border text-xs font-mono font-medium transition-all select-none ${active
                                        ? "bg-blue-500 border-blue-600 text-white shadow-inner shadow-blue-600/30"
                                        : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                                        }`}
                                >
                                    <span>{hour % 12 || 12}:00</span>
                                    <span className="text-[9px] font-normal opacity-70">{hour < 12 ? "AM" : "PM"}</span>
                                </button>
                            );
                        })}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-2">
                        {shiftHours.size === 0
                            ? "No shift hours selected — select at least one hour."
                            : `${shiftHours.size} hour${shiftHours.size !== 1 ? "s" : ""} selected (${Math.min(...shiftHours)}:00 - ${Math.max(...shiftHours) + 1}:00)`}
                    </p>
                </div>
            </div>

            <div className="space-y-2 relative">
                <Label className="flex items-center gap-2">
                    <Ban className="w-4 h-4 text-red-500" />
                    <span>Absence Map</span>
                    <span className="text-xs text-slate-500 font-normal ml-auto">Click to mark <span className="text-red-500 font-semibold">Unavailable</span></span>
                </Label>
                {autoSaved && (
                    <span className="absolute right-0 top-0 text-[10px] text-emerald-600 dark:text-emerald-400 font-medium bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 px-2 py-0.5 rounded animate-in fade-in duration-200">
                        Auto-saved
                    </span>
                )}
                <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2 md:p-3 overflow-x-auto">
                    <div className="flex gap-1.5 w-[520px] md:w-full">
                        <div className="flex flex-col gap-1 w-10 shrink-0 pt-6">
                            {DAYS.map(d => (
                                <div key={d} className="h-8 flex items-center justify-center text-[10px] font-medium text-slate-500">{d}</div>
                            ))}
                        </div>
                        <div className="flex-1 flex gap-1">
                            {HOURS.map(hour => (
                                <div key={hour} className="flex-1 flex flex-col gap-1 min-w-[30px]">
                                    <div className="h-5 flex items-center justify-center text-[10px] text-slate-400 font-mono mb-1">{hour}</div>
                                    {DAYS.map(day => {
                                        const isBlocked = blockedSlots.some(s => s.day === day && s.time === hour);
                                        const inShift = shiftHours.has(hour);
                                        return (
                                            <button
                                                type="button"
                                                key={`${day}-${hour}`}
                                                aria-pressed={isBlocked}
                                                aria-label={`${day} ${hour}:00 ${isBlocked ? "blocked" : inShift ? "on shift" : "off shift"}`}
                                                onClick={() => toggleBlocked(day, hour)}
                                                title={isBlocked ? `${day} ${hour}:00 - Blocked` : inShift ? `${day} ${hour}:00 - On Shift` : `${day} ${hour}:00 - Off Shift`}
                                                className={`h-8 rounded cursor-pointer transition-all border select-none ${
                                                    isBlocked
                                                        ? "bg-red-500 border-red-600 shadow-inner"
                                                        : inShift
                                                            ? "bg-blue-100 dark:bg-blue-500/20 border-blue-200 dark:border-blue-500/30 hover:bg-red-100 dark:hover:bg-red-500/20"
                                                            : "bg-slate-100 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-500/10 opacity-40"
                                                }`}
                                            />
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            <Button disabled={isSubmitting} type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white">
                {isSubmitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                {editingId ? "Update Faculty Constraints" : "Save Faculty Constraints"}
            </Button>

            {existingFaculty.length > 0 && (
                <div className="pt-4 mt-2 border-t border-slate-200 dark:border-slate-800">
                    <h4 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                        <Server className="w-4 h-4 text-emerald-500" />
                        Saved Faculty ({existingFaculty.length})
                    </h4>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-2">
                        {existingFaculty.map((f) => (
                            <button
                                type="button"
                                key={f.id}
                                onClick={() => startEditing(f)}
                                className={`w-full text-left flex flex-col bg-white dark:bg-slate-950 p-3 rounded-lg border text-sm transition-colors ${editingId === f.id ? "border-blue-500 ring-1 ring-blue-500" : "border-slate-200 dark:border-slate-800 hover:border-blue-300"}`}
                            >
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                    {f.name}{f.faculty_csv_id ? ` (${f.faculty_csv_id})` : ""}
                                </span>
                                <div className="flex gap-3 text-slate-500 text-xs mt-1">
                                    <span>Max: {f.max_load_hrs} hrs/wk</span>
                                    <span>Shift: {!f.shift_hours || f.shift_hours.length === 0 ? "Unset" : `${f.shift_hours[0]}:00-${f.shift_hours[f.shift_hours.length - 1] + 1}:00`}</span>
                                    <span>Blocked: {(f.blocked_slots || []).length} slots</span>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </form>
    );
}
