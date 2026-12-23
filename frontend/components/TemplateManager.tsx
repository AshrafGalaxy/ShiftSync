"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { toast } from "sonner";
import { createClient } from "@/utils/supabase/client";
import {
    BookmarkPlus, FolderOpen, Loader2, Trash2, Clock,
    AlertTriangle, Building, Users, BookOpen, ChevronRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle,
    DialogFooter, DialogDescription,
} from "@/components/ui/dialog";

interface Template {
    id: string;
    name: string;
    created_at: string;
    snapshot: {
        rooms: Record<string, unknown>[];
        faculty: Record<string, unknown>[];
        workloads: Record<string, unknown>[];
    };
}

interface Props {
    institutionId: string;
    onTemplateLoaded: () => void;
}

export default function TemplateManager({ institutionId, onTemplateLoaded }: Props) {
    const supabase = useRef(createClient()).current;
    const [templates, setTemplates] = useState<Template[]>([]);
    const [isSaveOpen, setIsSaveOpen] = useState(false);
    const [isLoadOpen, setIsLoadOpen] = useState(false);
    const [isDiffOpen, setIsDiffOpen] = useState(false);
    const [templateName, setTemplateName] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [isApplying, setIsApplying] = useState(false);
    const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const fetchTemplates = useCallback(async () => {
        if (!institutionId) return;
        setIsLoading(true);
        const { data, error } = await supabase
            .from("constraint_templates")
            .select("*")
            .eq("institution_id", institutionId)
            .order("created_at", { ascending: false });
        if (error) {
            toast.error("Failed to load templates", { description: error.message });
        } else {
            setTemplates((data ?? []) as Template[]);
        }
        setIsLoading(false);
    }, [supabase, institutionId]);

    useEffect(() => {
        const timer = setTimeout(() => { void fetchTemplates(); }, 0);
        return () => clearTimeout(timer);
    }, [fetchTemplates]);

    const handleSave = async () => {
        const name = templateName.trim();
        if (!name || !institutionId) return;
        setIsSaving(true);
        try {
            const [roomsRes, facultyRes, workloadsRes] = await Promise.all([
                supabase.from("rooms").select("*").eq("institution_id", institutionId),
                supabase.from("faculty_settings").select("*").eq("institution_id", institutionId),
                supabase.from("workloads").select("*").eq("institution_id", institutionId),
            ]);

            if (roomsRes.error) throw roomsRes.error;
            if (facultyRes.error) throw facultyRes.error;
            if (workloadsRes.error) throw workloadsRes.error;

            const snapshot = {
                rooms: roomsRes.data ?? [],
                faculty: facultyRes.data ?? [],
                workloads: workloadsRes.data ?? [],
            };

            const { error } = await supabase.from("constraint_templates").insert({
                institution_id: institutionId,
                name,
                snapshot,
            });
            if (error) throw error;

            setTemplateName("");
            setIsSaveOpen(false);
            await fetchTemplates();
            toast.success(`Template "${name}" saved`);
        } catch (err: unknown) {
            toast.error("Save failed", { description: err instanceof Error ? err.message : "Unknown error" });
        } finally {
            setIsSaving(false);
        }
    };

    const handleSelectTemplate = (t: Template) => {
        setSelectedTemplate(t);
        setIsLoadOpen(false);
        setIsDiffOpen(true);
    };

    const handleApplyTemplate = async () => {
        if (!selectedTemplate) return;
        setIsApplying(true);
        try {
            const { error } = await supabase.rpc("apply_constraint_template", {
                p_template_id: selectedTemplate.id,
            });
            if (error) throw error;

            // Invalidate cached timetable snapshots after replacing source constraints
            try {
                Object.keys(sessionStorage)
                    .filter((k) => k.startsWith("tt_cache_"))
                    .forEach((k) => sessionStorage.removeItem(k));
                localStorage.setItem("force_tt_refresh", "1");
            } catch {
                // Ignore storage quota / privacy errors
            }

            const appliedName = selectedTemplate.name;
            setIsDiffOpen(false);
            setSelectedTemplate(null);
            onTemplateLoaded();
            toast.success(`Template "${appliedName}" applied`);
        } catch (err: unknown) {
            toast.error("Apply failed", { description: err instanceof Error ? err.message : "Unknown error" });
        } finally {
            setIsApplying(false);
        }
    };

    const handleDelete = async (id: string) => {
        setDeletingId(id);
        const { error } = await supabase
            .from("constraint_templates")
            .delete()
            .eq("id", id)
            .eq("institution_id", institutionId);
        if (error) {
            toast.error("Delete failed", { description: error.message });
        } else {
            setTemplates(prev => prev.filter(t => t.id !== id));
            toast.success("Template deleted");
        }
        setDeletingId(null);
    };

    const formatDate = (iso: string) =>
        new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

    return (
        <>
            <div className="bg-card flex flex-col items-start justify-between gap-3 rounded-xl border p-4 shadow-xs sm:flex-row sm:items-center">
                <div className="flex-1">
                    <p className="text-sm font-medium">Constraint Templates</p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                        {templates.length === 0
                            ? "No saved templates. Save current rooms, faculty, and workloads as a reusable semester config."
                            : `${templates.length} saved template${templates.length !== 1 ? "s" : ""} — restore any semester config instantly.`}
                    </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setIsLoadOpen(true)}
                        disabled={templates.length === 0}
                    >
                        <FolderOpen className="mr-1.5 size-4" /> Load
                    </Button>
                    <Button size="sm" onClick={() => setIsSaveOpen(true)}>
                        <BookmarkPlus className="mr-1.5 size-4" /> Save as Template
                    </Button>
                </div>
            </div>

            <Dialog open={isSaveOpen} onOpenChange={o => !o && setIsSaveOpen(false)}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <BookmarkPlus className="text-muted-foreground size-4" /> Save Current Config
                        </DialogTitle>
                        <DialogDescription>
                            All current rooms, faculty settings, and workloads will be saved as a named snapshot.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label htmlFor="tpl-name">Template Name</Label>
                        <Input
                            id="tpl-name"
                            autoFocus
                            placeholder="e.g. Semester 5 - 2026-27"
                            value={templateName}
                            onChange={e => setTemplateName(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && handleSave()}
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsSaveOpen(false)}>Cancel</Button>
                        <Button onClick={handleSave} disabled={isSaving || !templateName.trim()}>
                            {isSaving ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                            Save Snapshot
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={isLoadOpen} onOpenChange={o => !o && setIsLoadOpen(false)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <FolderOpen className="text-muted-foreground size-4" /> Saved Templates
                        </DialogTitle>
                        <DialogDescription>Select a template to preview before applying.</DialogDescription>
                    </DialogHeader>
                    <div className="max-h-[400px] space-y-2 overflow-y-auto py-2 pr-1">
                        {isLoading ? (
                            <div className="flex justify-center py-8"><Loader2 className="text-muted-foreground size-5 animate-spin" /></div>
                        ) : templates.length === 0 ? (
                            <p className="text-muted-foreground py-8 text-center text-sm">No templates saved yet.</p>
                        ) : (
                            templates.map(t => (
                                <div
                                    key={t.id}
                                    className="bg-muted/30 hover:bg-muted/50 flex items-center gap-3 rounded-lg border p-3.5 transition-colors"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium">{t.name}</p>
                                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                            <Badge variant="secondary" className="gap-1 text-[10px] tabular-nums">
                                                <Building className="size-3" /> {t.snapshot.rooms?.length ?? 0} rooms
                                            </Badge>
                                            <Badge variant="secondary" className="gap-1 text-[10px] tabular-nums">
                                                <Users className="size-3" /> {t.snapshot.faculty?.length ?? 0} faculty
                                            </Badge>
                                            <Badge variant="secondary" className="gap-1 text-[10px] tabular-nums">
                                                <BookOpen className="size-3" /> {t.snapshot.workloads?.length ?? 0} workloads
                                            </Badge>
                                            <span className="text-muted-foreground ml-auto flex items-center gap-1 text-[10px] tabular-nums">
                                                <Clock className="size-3" /> {formatDate(t.created_at)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1">
                                        <Button size="sm" className="h-8 text-xs" onClick={() => handleSelectTemplate(t)}>
                                            Load <ChevronRight className="ml-1 size-3" />
                                        </Button>
                                        <Button
                                            size="icon"
                                            variant="ghost"
                                            aria-label={`Delete template ${t.name}`}
                                            className="text-muted-foreground hover:text-destructive size-8"
                                            onClick={() => handleDelete(t.id)}
                                            disabled={deletingId === t.id}
                                        >
                                            {deletingId === t.id
                                                ? <Loader2 className="size-3.5 animate-spin" />
                                                : <Trash2 className="size-3.5" />}
                                        </Button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog open={isDiffOpen} onOpenChange={o => !o && setIsDiffOpen(false)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <AlertTriangle className="size-4 text-amber-500" /> Confirm Template Load
                        </DialogTitle>
                        <DialogDescription>
                            Loading <strong>&quot;{selectedTemplate?.name}&quot;</strong> will replace all current configuration atomically.
                        </DialogDescription>
                    </DialogHeader>
                    {selectedTemplate && (
                        <div className="space-y-3 py-2">
                            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
                                <p className="mb-2 font-medium">This will overwrite:</p>
                                <ul className="space-y-1 text-xs">
                                    <li className="flex items-center gap-2"><Building className="size-3.5" /> All rooms replaced with <strong>{selectedTemplate.snapshot.rooms?.length ?? 0}</strong> rooms</li>
                                    <li className="flex items-center gap-2"><Users className="size-3.5" /> All faculty settings replaced with <strong>{selectedTemplate.snapshot.faculty?.length ?? 0}</strong> records</li>
                                    <li className="flex items-center gap-2"><BookOpen className="size-3.5" /> All workloads replaced with <strong>{selectedTemplate.snapshot.workloads?.length ?? 0}</strong> workloads</li>
                                </ul>
                            </div>
                            <p className="text-muted-foreground text-xs">This action cannot be undone. Save a snapshot of your current config first if needed.</p>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDiffOpen(false)}>Cancel</Button>
                        <Button onClick={handleApplyTemplate} disabled={isApplying}>
                            {isApplying ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                            Yes, Apply Template
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
