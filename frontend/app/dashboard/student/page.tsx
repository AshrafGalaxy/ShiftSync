"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Clock, Loader2, MapPin, User } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/utils/supabase/client";

interface StudentSlot {
    day: string;
    time_slot: number;
    subject: string;
    room: string;
    type?: string;
    faculty_name?: string;
    faculty_id?: string;
    targets?: string[];
    target_groups?: string[];
    needs_room_assignment?: boolean;
}

const DAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function formatHour(hour: number): string {
    const period = hour >= 12 ? "PM" : "AM";
    const h = hour % 12 || 12;
    return `${String(h).padStart(2, "0")}:00 ${period}`;
}

export default function StudentSchedulePage() {
    const [isLoading, setIsLoading] = useState(true);
    const [batchGroup, setBatchGroup] = useState<string | null>(null);
    const [institutionName, setInstitutionName] = useState<string>("ShiftSync");
    const [slots, setSlots] = useState<StudentSlot[]>([]);
    const [error, setError] = useState<string | null>(null);

    const supabase = createClient();

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) {
                    setError("Please sign in to view your schedule.");
                    return;
                }

                const { data: profile, error: pErr } = await supabase
                    .from("profiles")
                    .select("institution_id, role, batch_group")
                    .eq("id", user.id)
                    .single();
                if (pErr || !profile?.institution_id) {
                    setError("No institution profile found for this account.");
                    return;
                }

                if (!cancelled) setBatchGroup(profile.batch_group ?? null);

                const { data: inst } = await supabase
                    .from("institutions")
                    .select("name")
                    .eq("id", profile.institution_id)
                    .single();
                if (!cancelled && inst?.name) setInstitutionName(inst.name);

                const { data: activeTT, error: tErr } = await supabase
                    .from("generated_timetables")
                    .select("matrix_data")
                    .eq("institution_id", profile.institution_id)
                    .eq("is_active", true)
                    .maybeSingle();
                if (tErr) {
                    setError(tErr.message);
                    return;
                }

                const raw = activeTT?.matrix_data;
                const list: StudentSlot[] = Array.isArray(raw)
                    ? (raw as StudentSlot[])
                    : (Array.isArray(raw?.schedule) ? (raw.schedule as StudentSlot[]) : []);

                const batch = (profile.batch_group ?? "").trim().toLowerCase();
                const filtered = batch
                    ? list.filter((s) => {
                        const groups = s.targets ?? s.target_groups ?? [];
                        return groups.some((g) => {
                            const norm = g.trim().toLowerCase();
                            return norm === batch || batch.includes(norm) || norm.includes(batch);
                        });
                    })
                    : list;

                filtered.sort((a, b) => {
                    const di = DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day);
                    return di !== 0 ? di : a.time_slot - b.time_slot;
                });

                if (!cancelled) setSlots(filtered);
            } catch (err: unknown) {
                if (!cancelled) {
                    setError(err instanceof Error ? err.message : "Failed to load schedule.");
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        void load();
        return () => { cancelled = true; };
    }, [supabase]);

    if (isLoading) {
        return (
            <div className="h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 className="w-7 h-7 animate-spin text-sky-500" />
                <p className="text-sm">Loading schedule...</p>
            </div>
        );
    }

    const byDay = DAY_ORDER
        .map((day) => ({ day, items: slots.filter((s) => s.day === day) }))
        .filter((g) => g.items.length > 0);

    return (
        <div className="space-y-6 max-w-5xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                        <CalendarDays className="w-6 h-6 text-sky-500" />
                        My Schedule
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        {institutionName} &middot; Read-only student view
                    </p>
                </div>
                <Badge variant="outline" className="text-xs px-3 py-1">
                    {batchGroup ? `Batch: ${batchGroup}` : "All Batches"}
                </Badge>
            </div>

            {error && (
                <Card className="border-red-200 dark:border-red-900/50 bg-red-50/60 dark:bg-red-950/20">
                    <CardContent className="p-4 text-sm text-red-700 dark:text-red-300">
                        {error}
                    </CardContent>
                </Card>
            )}

            {!error && byDay.length === 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">No classes scheduled</CardTitle>
                        <CardDescription>
                            No active timetable entries match your batch yet.
                        </CardDescription>
                    </CardHeader>
                </Card>
            )}

            <div className="grid gap-4">
                {byDay.map(({ day, items }) => (
                    <Card key={day}>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-base">{day}</CardTitle>
                        </CardHeader>
                        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {items.map((slot, idx) => (
                                <div
                                    key={`${day}-${slot.time_slot}-${slot.subject}-${idx}`}
                                    className={`rounded-lg border p-3 space-y-1.5 ${
                                        slot.needs_room_assignment
                                            ? "border-amber-300 bg-amber-50/60 dark:border-amber-700 dark:bg-amber-950/20"
                                            : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40"
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-mono text-slate-500 flex items-center gap-1">
                                            <Clock className="w-3 h-3" />
                                            {formatHour(slot.time_slot)}
                                        </span>
                                        <Badge variant="secondary" className="text-[10px]">
                                            {slot.type ?? "Theory"}
                                        </Badge>
                                    </div>
                                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                        {slot.subject}
                                    </p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1">
                                        <MapPin className="w-3 h-3 shrink-0" />
                                        {slot.room}
                                    </p>
                                    <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1">
                                        <User className="w-3 h-3 shrink-0" />
                                        {slot.faculty_name ?? slot.faculty_id ?? "TBD"}
                                    </p>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                ))}
            </div>
        </div>
    );
}
