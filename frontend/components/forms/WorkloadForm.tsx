"use client";
import { toast } from "sonner";

import { useState, useEffect, useRef, useCallback } from "react";
import { Plus, Loader2, Server, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/utils/supabase/client";

interface FacultyOption {
    id: string;
    name: string;
    faculty_csv_id?: string | null;
    class_teacher_for?: string | null;
}

interface WorkloadRow {
    id: string;
    faculty_id: string;
    subject_code: string;
    type: string;
    target_groups?: string[];
    weekly_hours: number;
    min_room_capacity?: number | null;
}

export default function WorkloadForm({ onSuccess }: { onSuccess: () => void }) {
    const [institutionId, setInstitutionId] = useState<string | null>(null);
    const [facultyId, setFacultyId] = useState("");
    const [subjectCode, setSubjectCode] = useState("");
    const [type, setType] = useState("Theory");
    const [targetGroups, setTargetGroups] = useState("");
    const [weeklyHours, setWeeklyHours] = useState("");
    const [consecutiveHours, setConsecutiveHours] = useState("1");
    const [requiredTags, setRequiredTags] = useState("");
    const [minRoomCapacity, setMinRoomCapacity] = useState("");
    const [isOnline, setIsOnline] = useState(false);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [existingFaculty, setExistingFaculty] = useState<FacultyOption[]>([]);
    const [existingWorkloads, setExistingWorkloads] = useState<WorkloadRow[]>([]);
    const supabase = useRef(createClient()).current;

    const fetchData = useCallback(async () => {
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

        const [fRes, wRes] = await Promise.all([
            supabase
                .from("faculty_settings")
                .select("id, name, faculty_csv_id, class_teacher_for")
                .eq("institution_id", instId)
                .eq("is_archived", false)
                .order("name", { ascending: true }),
            supabase
                .from("workloads")
                .select("id, faculty_id, subject_code, type, target_groups, weekly_hours, min_room_capacity")
                .eq("institution_id", instId)
                .order("created_at", { ascending: false }),
        ]);

        if (fRes.data) {
            setExistingFaculty(fRes.data as FacultyOption[]);
            if (fRes.data.length > 0) {
                setFacultyId(prev => prev || fRes.data[0].id);
            }
        }
        if (wRes.data) setExistingWorkloads(wRes.data as WorkloadRow[]);
    }, [supabase]);

    useEffect(() => {
        const timer = setTimeout(() => { void fetchData(); }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            if (!institutionId) throw new Error("Missing Global Settings. Please complete Step 1 first.");
            if (!facultyId) throw new Error("Please select a Faculty member to assign this workload to.");

            const parsedWeekly = parseInt(weeklyHours, 10);
            const parsedConsec = parseInt(consecutiveHours, 10);
            if (!Number.isFinite(parsedWeekly) || parsedWeekly <= 0) throw new Error("Weekly hours must be > 0.");
            if (!Number.isFinite(parsedConsec) || parsedConsec <= 0) throw new Error("Consecutive hours must be > 0.");
            if (parsedWeekly % parsedConsec !== 0) {
                throw new Error(`Weekly hours (${parsedWeekly}) must be divisible by consecutive hours (${parsedConsec}).`);
            }

            const parsedMinCap = minRoomCapacity.trim() ? parseInt(minRoomCapacity.trim(), 10) : null;
            if (parsedMinCap !== null && (!Number.isFinite(parsedMinCap) || parsedMinCap <= 0)) {
                throw new Error("Minimum room capacity must be a positive integer.");
            }

            const targetsArray = targetGroups.split(",").map(t => t.trim()).filter(Boolean);
            if (targetsArray.length === 0) throw new Error("Provide at least one target group.");
            const tagsArray = requiredTags.split(",").map(t => t.trim()).filter(Boolean);

            const { error } = await supabase.from("workloads").insert({
                institution_id: institutionId,
                faculty_id: facultyId,
                subject_code: subjectCode.trim(),
                type,
                target_groups: targetsArray,
                weekly_hours: parsedWeekly,
                consecutive_hours: parsedConsec,
                required_tags: tagsArray,
                min_room_capacity: parsedMinCap,
                is_online: isOnline,
            });

            if (error) throw error;

            toast.success("Workload added", { description: `${subjectCode.trim()} workload saved.` });
            setSubjectCode("");
            setTargetGroups("");
            setWeeklyHours("");
            setConsecutiveHours(type === "Theory" ? "1" : "2");
            setRequiredTags("");
            setMinRoomCapacity("");
            await fetchData();
            onSuccess();
        } catch (err: unknown) {
            toast.error("Failed to add workload", { description: err instanceof Error ? err.message : "Unknown error" });
        } finally {
            setIsSubmitting(false);
        }
    };

    const facultyNameMap = new Map(existingFaculty.map(f => [f.id, f.name]));

    return (
        <form onSubmit={handleSubmit} className="space-y-4 max-w-xl mx-auto border border-slate-200 dark:border-slate-800 p-6 rounded-xl bg-slate-50 dark:bg-slate-900/50">
            <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 p-4 rounded-lg flex gap-3 text-sm text-blue-800 dark:text-blue-200 mb-4">
                <Info className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                    <strong>Workload Guide:</strong> Link subjects to faculty here. Use specific Target Groups (like `SY-CSDS-A` or batch `B1`) to prevent division overlaps. Lab sessions typically require 2 consecutive hours.
                </div>
            </div>

            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-4">Assign Class to Faculty</h3>

            <div className="space-y-2">
                <Label htmlFor="wl-faculty">Assign to Faculty</Label>
                <select
                    id="wl-faculty"
                    className="flex h-10 w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white focus:outline-none focus:ring-2 focus:ring-slate-950 dark:border-slate-800 dark:bg-slate-950 dark:focus:ring-slate-300"
                    value={facultyId} onChange={e => setFacultyId(e.target.value)} required
                >
                    <option value="" disabled>Select a faculty member...</option>
                    {existingFaculty.map((f) => (
                        <option key={f.id} value={f.id}>
                            {f.name}{f.faculty_csv_id ? ` (${f.faculty_csv_id})` : ""} {f.class_teacher_for ? `- Class Teacher: ${f.class_teacher_for}` : ""}
                        </option>
                    ))}
                </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="wl-subject">Subject Code / Name</Label>
                    <Input id="wl-subject" required placeholder="DS2012_ML" value={subjectCode} onChange={e => setSubjectCode(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="wl-type">Event Type</Label>
                    <select
                        id="wl-type"
                        className="flex h-10 w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white focus:outline-none focus:ring-2 focus:ring-slate-950 dark:border-slate-800 dark:bg-slate-950 dark:focus:ring-slate-300"
                        value={type} onChange={e => {
                            setType(e.target.value);
                            if (e.target.value === "Lab" || e.target.value === "Tutorial") setConsecutiveHours("2");
                            if (e.target.value === "Theory") setConsecutiveHours("1");
                        }}
                    >
                        <option value="Theory">Theory (Lectures)</option>
                        <option value="Lab">Lab</option>
                        <option value="Tutorial">Tutorial</option>
                    </select>
                </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor="wl-targets">Target Groups / Divisions (Comma separated)</Label>
                <Input id="wl-targets" required placeholder="SY-CSDS-A, B1" value={targetGroups} onChange={e => setTargetGroups(e.target.value)} />
            </div>

            <div className="flex items-center space-x-3 my-2 bg-white dark:bg-slate-950 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                <input
                    type="checkbox"
                    id="isOnline"
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600 dark:border-slate-700 dark:bg-slate-900"
                    checked={isOnline}
                    onChange={e => setIsOnline(e.target.checked)}
                />
                <Label htmlFor="isOnline" className="text-sm font-medium cursor-pointer text-slate-800 dark:text-slate-200">
                    Virtual / Online Class Bypass (Skips physical room allocation constraints)
                </Label>
            </div>

            <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="wl-weekly">Weekly Hours</Label>
                    <Input id="wl-weekly" required type="number" min="1" max="20" placeholder="3" value={weeklyHours} onChange={e => setWeeklyHours(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="wl-consec">Consecutive Hrs</Label>
                    <Input id="wl-consec" required type="number" min="1" max="4" placeholder="1" value={consecutiveHours} onChange={e => setConsecutiveHours(e.target.value)} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="wl-min-cap">Min Seats (Opt)</Label>
                    <Input id="wl-min-cap" type="number" min="1" max="1000" placeholder="e.g. 60" value={minRoomCapacity} onChange={e => setMinRoomCapacity(e.target.value)} />
                </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor="wl-tags">Required Room Tags (Optional)</Label>
                <Input id="wl-tags" placeholder="Computer_Lab" value={requiredTags} onChange={e => setRequiredTags(e.target.value)} />
                <p className="text-[10px] text-slate-500">Maps to tags created in the Physical Rooms tab.</p>
            </div>

            <Button disabled={isSubmitting || existingFaculty.length === 0} type="submit" className="w-full mt-2">
                {isSubmitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                Save Workload Assignment
            </Button>
            {existingFaculty.length === 0 && (
                <p className="text-xs text-red-500 text-center mt-2">You must create at least one faculty member before assigning workloads.</p>
            )}

            {existingWorkloads.length > 0 && (
                <div className="pt-6 mt-4 border-t border-slate-200 dark:border-slate-800">
                    <h4 className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                        <Server className="w-4 h-4 text-emerald-500" />
                        Live Workload Records ({existingWorkloads.length})
                    </h4>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                        {existingWorkloads.map((w) => (
                            <div key={w.id} className="flex justify-between items-center bg-white dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-sm">
                                <div>
                                    <span className="font-semibold text-slate-800 dark:text-slate-200 block">{w.subject_code}</span>
                                    <span className="text-xs text-slate-500">
                                        {w.type} • Targets: {w.target_groups?.join(", ")}
                                        {w.min_room_capacity ? ` • >=${w.min_room_capacity} seats` : ""}
                                    </span>
                                </div>
                                <div className="text-right">
                                    <span className="font-mono text-xs text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/30 px-2 py-1 rounded">
                                        {facultyNameMap.get(w.faculty_id) ?? `Faculty ${w.faculty_id.slice(0, 4)}`}
                                    </span>
                                    <span className="block text-xs text-slate-500 mt-1">{w.weekly_hours}h/wk</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </form>
    );
}
