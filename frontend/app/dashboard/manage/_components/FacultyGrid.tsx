"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/utils/supabase/client";
import { DataGrid } from "./DataGrid";
import { Faculty } from "../page";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Users, AlertTriangle, Archive, RotateCcw, Trash2, Edit2 } from "lucide-react";

interface FacultyGridProps {
    data: Faculty[];
    institutionId: string | null;
    onDataChange: () => void;
    workloads?: { faculty_id: string; weekly_hours: number }[];
    assignedLoadMap?: Record<string, number>;
}

export default function FacultyGrid({ data, institutionId, onDataChange, workloads = [], assignedLoadMap }: FacultyGridProps) {
    const [editingFaculty, setEditingFaculty] = useState<Faculty | null>(null);
    const [pendingDeleteFaculty, setPendingDeleteFaculty] = useState<Faculty | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [archivingId, setArchivingId] = useState<string | null>(null);
    const supabase = createClient();

    // Build assigned-hours map from workloads
    const assignedMap: Record<string, number> = {};
    workloads.forEach(w => { assignedMap[w.faculty_id] = (assignedMap[w.faculty_id] || 0) + w.weekly_hours; });

    const handleDelete = async (id: string) => {
        let q = supabase.from("faculty_settings").delete().eq("id", id);
        if (institutionId) q = q.eq("institution_id", institutionId);
        const { error } = await q;
        if (error) { toast.error("Delete failed", { description: error.message }); return; }
        toast.success("Faculty member deleted.");
        onDataChange();
    };

    const handleArchive = async (id: string, currentState: boolean) => {
        setArchivingId(id);
        let q = supabase.from("faculty_settings").update({ is_archived: !currentState }).eq("id", id);
        if (institutionId) q = q.eq("institution_id", institutionId);
        const { error } = await q;
        if (error) { toast.error("Archive failed", { description: error.message }); }
        else { toast.success(currentState ? "Faculty restored." : "Faculty archived."); }
        setArchivingId(null);
        onDataChange();
    };

    const handleEdit = (f: Faculty) => {
        setEditingFaculty({ ...f });
    };

    const handleSave = async () => {
        if (!editingFaculty) return;
        const maxLoad = Number(editingFaculty.max_load_hrs);
        const maxCont = Number(editingFaculty.max_continuous_hrs);
        if (!Number.isInteger(maxLoad) || maxLoad < 1) {
            toast.warning("Max weekly load must be at least 1 hour.");
            return;
        }
        if (!Number.isInteger(maxCont) || maxCont < 1 || maxCont > 8) {
            toast.warning("Continuous hours limit must be between 1 and 8.");
            return;
        }
        const invalidShift = (editingFaculty.shift_hours || []).some((h) => !Number.isInteger(h) || h < 0 || h > 23);
        if (invalidShift) {
            toast.warning("Shift hours must be whole numbers between 0 and 23.");
            return;
        }
        setIsSaving(true);
        try {
            let q = supabase
                .from("faculty_settings")
                .update({
                    max_load_hrs: maxLoad,
                    max_continuous_hrs: maxCont,
                    shift_hours: editingFaculty.shift_hours,
                    class_teacher_for: editingFaculty.class_teacher_for || null,
                })
                .eq("id", editingFaculty.id);
            if (institutionId) q = q.eq("institution_id", institutionId);
            const { error } = await q;

            if (error) throw error;
            toast.success("Faculty settings updated.");
            setEditingFaculty(null);
            onDataChange();
        } catch (err: unknown) {
            toast.error("Save failed", { description: err instanceof Error ? err.message : "Unknown error" });
        } finally {
            setIsSaving(false);
        }
    };

    const formatShift = (hours: number[]) => {
        if (!hours || hours.length === 0) return "—";
        const sorted = [...hours].sort((a, b) => a - b);
        const start = sorted[0];
        const end = sorted[sorted.length - 1] + 1;
        return `${start}:00 – ${end}:00`;
    };

    const columns = [
        {
            key: "full_name",
            header: "Faculty Name",
            width: "w-48",
            render: (f: Faculty) => (
                <div className="flex items-center gap-2">
                    <div className={f.is_archived ? "opacity-50" : ""}>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{f.full_name ?? "Unknown"}</p>
                        <p className="text-xs text-slate-400 font-mono">{f.id.slice(0, 8)}…</p>
                    </div>
                    {f.is_archived && (
                        <Badge className="text-[10px] bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20 shrink-0">Archived</Badge>
                    )}
                </div>
            ),
        },
        {
            key: "max_load_hrs",
            header: "Max Load",
            render: (f: Faculty) => (
                <span className="font-mono font-medium text-slate-800 dark:text-slate-200">{f.max_load_hrs} hrs/wk</span>
            ),
        },
        {
            key: "max_continuous_hrs",
            header: "Continuous Limit",
            render: (f: Faculty) => (
                <Badge variant="outline" className="text-xs font-mono">
                    {f.max_continuous_hrs} hrs max
                </Badge>
            ),
        },
        {
            key: "shift_hours",
            header: "Shift",
            render: (f: Faculty) => (
                <span className="text-xs text-slate-600 dark:text-slate-400">{formatShift(f.shift_hours)}</span>
            ),
        },
        {
            key: "load",
            header: "Assigned Load",
            render: (f: Faculty) => {
                // Prefer real timetable slot counts; fall back to workload weekly_hours
                const hasTimetableData = assignedLoadMap !== undefined;
                const assigned = hasTimetableData
                    ? (assignedLoadMap?.[f.id] ?? 0)
                    : (assignedMap[f.id] || 0);
                const max = f.max_load_hrs ?? 0;
                const pct = max > 0 ? Math.min(100, Math.round((assigned / max) * 100)) : 0;

                if (hasTimetableData && assigned === 0 && Object.keys(assignedLoadMap ?? {}).length === 0) {
                    return <span className="text-xs text-slate-400">No timetable</span>;
                }

                const color = pct > 90 ? "bg-red-500" : pct > 70 ? "bg-amber-500" : "bg-emerald-500";
                const textColor = pct > 90 ? "text-red-600 dark:text-red-400" : pct > 70 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400";
                return (
                    <div className="flex flex-col gap-1 min-w-[80px]">
                        <span className={`text-xs font-semibold ${textColor}`}>{assigned} / {max} hrs</span>
                        <div className="h-1 rounded-full bg-slate-200 dark:bg-slate-700">
                            <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
                        </div>
                    </div>
                );
            },
        },
        {
            key: "class_teacher_for",
            header: "Class Teacher",
            render: (f: Faculty) => (
                f.class_teacher_for
                    ? <Badge className="bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20 text-xs font-normal">{f.class_teacher_for}</Badge>
                    : <span className="text-slate-400 text-xs italic">None</span>
            ),
        },
    ];

    const customActions = (row: Faculty) => (
        <div className="flex items-center justify-end gap-1">
            {!row.is_archived && (
                <Button size="sm" variant="ghost" aria-label={`Edit ${row.full_name ?? "faculty"}`} className="h-7 w-7 p-0 opacity-70 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50" onClick={() => handleEdit(row)} title="Edit">
                    <Edit2 className="w-3.5 h-3.5" />
                </Button>
            )}
            <Button
                size="sm" variant="ghost"
                aria-label={`${row.is_archived ? "Restore" : "Archive"} ${row.full_name ?? "faculty"}`}
                className={`h-7 w-7 p-0 opacity-70 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity ${ row.is_archived ? "text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/50" : "text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/50" }`}
                onClick={() => handleArchive(row.id, !!row.is_archived)}
                disabled={archivingId === row.id}
                title={row.is_archived ? "Restore" : "Archive"}
            >
                {archivingId === row.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : row.is_archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
            </Button>
            {row.is_archived && (
                <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 w-7 p-0 opacity-70 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50"
                    onClick={() => setPendingDeleteFaculty(row)}
                    title="Permanently Delete"
                    aria-label={`Permanently delete ${row.full_name ?? "faculty"}`}
                >
                    <Trash2 className="w-3.5 h-3.5" />
                </Button>
            )}
        </div>
    );

    return (
        <>
            <DataGrid
                data={data}
                columns={columns}
                onDelete={handleDelete}
                onEdit={handleEdit}
                searchKeys={["full_name", "class_teacher_for"]}
                emptyMessage="No faculty configured yet. Add faculty in the Overview tab."
                customActions={customActions}
            />

            {/* Permanent Delete Confirmation Modal */}
            <Dialog open={!!pendingDeleteFaculty} onOpenChange={(open) => { if (!open && !isDeleting) setPendingDeleteFaculty(null); }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600">
                            <AlertTriangle className="w-4 h-4" />
                            Permanently Delete Faculty?
                        </DialogTitle>
                        <DialogDescription>
                            Deleting <span className="font-semibold text-slate-800 dark:text-slate-200">{pendingDeleteFaculty?.full_name ?? "this faculty member"}</span> will permanently remove their profile and cascade-delete all workloads assigned to them. This cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="ghost" disabled={isDeleting} onClick={() => setPendingDeleteFaculty(null)}>Cancel</Button>
                        <Button
                            variant="destructive"
                            disabled={isDeleting}
                            onClick={async () => {
                                if (!pendingDeleteFaculty) return;
                                setIsDeleting(true);
                                try {
                                    await handleDelete(pendingDeleteFaculty.id);
                                    setPendingDeleteFaculty(null);
                                } finally {
                                    setIsDeleting(false);
                                }
                            }}
                        >
                            {isDeleting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                            Permanently Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Edit Modal */}
            <Dialog open={!!editingFaculty} onOpenChange={(open) => !open && setEditingFaculty(null)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Users className="w-4 h-4 text-blue-500" />
                            Edit Faculty Settings
                        </DialogTitle>
                        <DialogDescription>
                            <span className="font-medium text-slate-700 dark:text-slate-300">{editingFaculty?.full_name}</span> — update scheduling constraints below.
                        </DialogDescription>
                    </DialogHeader>
                    {editingFaculty && (
                        <div className="space-y-4 py-2">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <Label>Max Weekly Load (hrs)</Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        value={editingFaculty.max_load_hrs}
                                        onChange={(e) => setEditingFaculty({ ...editingFaculty, max_load_hrs: parseInt(e.target.value) || 1 })}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Continuous Hrs Limit</Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        max={8}
                                        value={editingFaculty.max_continuous_hrs}
                                        onChange={(e) => setEditingFaculty({ ...editingFaculty, max_continuous_hrs: parseInt(e.target.value) || 1 })}
                                    />
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <Label>Shift Hours (space-separated integers, 24hr)</Label>
                                <Input
                                    value={(editingFaculty.shift_hours || []).join(" ")}
                                    onChange={(e) =>
                                        setEditingFaculty({
                                            ...editingFaculty,
                                            shift_hours: e.target.value.split(/\s+/).map(Number).filter((n) => !isNaN(n) && n > 0),
                                        })
                                    }
                                    placeholder="e.g. 8 9 10 11 12 13 14"
                                />
                                <p className="text-xs text-slate-400">Each integer = one active hour slot. e.g. &quot;8 9 10&quot; = 8AM–11AM shift.</p>
                            </div>
                            <div className="space-y-1.5">
                                <Label>Class Teacher For (Division ID)</Label>
                                <Input
                                    value={editingFaculty.class_teacher_for ?? ""}
                                    onChange={(e) => setEditingFaculty({ ...editingFaculty, class_teacher_for: e.target.value || null })}
                                    placeholder="e.g. SY-CS-A (leave blank if none)"
                                />
                            </div>
                            <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-xs text-amber-800 dark:text-amber-200">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>Deleting this faculty will also cascade-delete all their workload assignments. Use the delete button on the row only when certain.</span>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setEditingFaculty(null)}>Cancel</Button>
                        <Button
                            onClick={handleSave}
                            disabled={isSaving}
                            className="bg-blue-600 hover:bg-blue-700 text-white"
                        >
                            {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                            Save Changes
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
