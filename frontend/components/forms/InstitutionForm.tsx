"use client";
import { toast } from "sonner";

import { useState, useEffect, useRef, useCallback } from "react";
import { Loader2, Save, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/utils/supabase/client";

const DAYS_OF_WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function InstitutionForm({ onSuccess }: { onSuccess: () => void }) {
    const [name, setName] = useState("ShiftSync College");
    const [activeDays, setActiveDays] = useState<string[]>(["Mon", "Tue", "Wed", "Thu", "Fri"]);
    const [startHour, setStartHour] = useState(8);
    const [endHour, setEndHour] = useState(16);
    const [lunchMap, setLunchMap] = useState<Record<string, number>>({ Mon: 13, Tue: 13, Wed: 13, Thu: 13, Fri: 13 });
    const [maxContinuous, setMaxContinuous] = useState<number | "">(2);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const supabase = useRef(createClient()).current;

    const fetchConfig = useCallback(async () => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { data: profile } = await supabase.from("profiles").select("institution_id").eq("id", user.id).single();
        if (!profile?.institution_id) return;
        const { data, error } = await supabase.from("institutions").select("*").eq("id", profile.institution_id).single();
        if (error) {
            toast.error("Failed to load institution settings", { description: error.message });
            return;
        }
        if (data) {
            setName(data.name || "ShiftSync College");
            const days: string[] = Array.isArray(data.days_active) && data.days_active.length > 0
                ? data.days_active
                : ["Mon", "Tue", "Wed", "Thu", "Fri"];
            setActiveDays(days);
            if (Array.isArray(data.time_slots) && data.time_slots.length > 0) {
                setStartHour(Math.min(...data.time_slots));
                setEndHour(Math.max(...data.time_slots) + 1);
            }
            if (typeof data.lunch_slot === "number") {
                const newMap: Record<string, number> = {};
                days.forEach((d) => { newMap[d] = data.lunch_slot; });
                setLunchMap(newMap);
            } else if (data.lunch_slot && typeof data.lunch_slot === "object") {
                setLunchMap(data.lunch_slot as Record<string, number>);
            }
            setMaxContinuous(data.max_continuous_lectures ?? 2);
        }
    }, [supabase]);

    useEffect(() => {
        const timer = setTimeout(() => { void fetchConfig(); }, 0);
        return () => clearTimeout(timer);
    }, [fetchConfig]);

    const toggleDay = (day: string) => {
        if (activeDays.includes(day)) {
            setActiveDays(activeDays.filter(d => d !== day));
        } else {
            setActiveDays([...activeDays, day]);
            const clampedLunch = Math.min(Math.max(13, startHour), Math.max(startHour, endHour - 1));
            setLunchMap(prev => ({ ...prev, [day]: prev[day] ?? clampedLunch }));
        }
    };

    const updateLunchForDay = (day: string, slot: number) => {
        setLunchMap(prev => ({ ...prev, [day]: slot }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            const trimmedName = name.trim();
            if (!trimmedName) throw new Error("Institution name is required.");
            if (activeDays.length === 0) throw new Error("Select at least one active working day.");
            if (startHour >= endHour) throw new Error("Shift start hour must be before end hour.");

            const normalizedLunch: Record<string, number> = {};
            for (const d of activeDays) {
                const hr = lunchMap[d] ?? 13;
                if (hr < startHour || hr >= endHour) {
                    throw new Error(`Lunch hour for ${d} (${hr}:00) must fall within ${startHour}:00 - ${endHour - 1}:00.`);
                }
                normalizedLunch[d] = hr;
            }

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Not logged in");

            const { data: profile, error: profErr } = await supabase
                .from("profiles")
                .select("institution_id")
                .eq("id", user.id)
                .single();
            if (profErr) throw profErr;

            const slots: number[] = [];
            for (let i = startHour; i < endHour; i++) slots.push(i);

            const payload = {
                name: trimmedName,
                days_active: activeDays,
                time_slots: slots,
                lunch_slot: normalizedLunch,
                max_continuous_lectures: maxContinuous === "" ? 2 : Math.max(1, maxContinuous),
            };

            if (profile?.institution_id) {
                const { error } = await supabase.from("institutions").update(payload).eq("id", profile.institution_id);
                if (error) throw error;
            } else {
                const { error: rpcErr } = await supabase.rpc("bootstrap_institution_admin", {
                    p_name: trimmedName,
                    p_days_active: activeDays,
                    p_time_slots: slots,
                    p_lunch_slot: normalizedLunch,
                });
                if (rpcErr) throw rpcErr;
            }

            toast.success("Global settings saved");
            onSuccess();
        } catch (err: unknown) {
            toast.error("Save failed", { description: err instanceof Error ? err.message : "Unknown error" });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6 max-w-2xl mx-auto border border-slate-200 dark:border-slate-800 p-6 rounded-xl bg-slate-50 dark:bg-slate-900/50">
            <div className="bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 p-4 rounded-lg flex gap-3 text-sm text-blue-800 dark:text-blue-200">
                <Info className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                    <strong>Global Settings Guide:</strong> Define the foundational rules of your college here. These settings dictate the bounds of the generated timetable.
                </div>
            </div>

            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-50 pt-2 border-t border-slate-200 dark:border-slate-800">
                Foundational Constraints
            </h3>

            <div className="space-y-3">
                <Label htmlFor="inst-name">Institution / College Name</Label>
                <Input id="inst-name" required placeholder="e.g. Example Engineering College" value={name} onChange={e => setName(e.target.value)} />
            </div>

            <div className="space-y-3 pt-2">
                <Label>Active Working Days</Label>
                <div className="flex flex-wrap gap-2">
                    {DAYS_OF_WEEK.map(day => (
                        <button
                            type="button"
                            key={day}
                            aria-pressed={activeDays.includes(day)}
                            onClick={() => toggleDay(day)}
                            className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors border ${activeDays.includes(day)
                                ? "bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-950 dark:text-slate-400 dark:border-slate-800 dark:hover:bg-slate-900"
                                }`}
                        >
                            {day}
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="inst-start">Shift Start Hour (24h)</Label>
                    <select
                        id="inst-start"
                        className="flex h-10 w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white focus:outline-none focus:ring-2 focus:ring-slate-950 dark:border-slate-800 dark:bg-slate-950 dark:focus:ring-slate-300"
                        value={startHour} onChange={e => setStartHour(parseInt(e.target.value, 10))}
                    >
                        {[6, 7, 8, 9, 10, 11].map(h => <option key={h} value={h}>{h}:00</option>)}
                    </select>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="inst-end">Shift End Hour (24h)</Label>
                    <select
                        id="inst-end"
                        className="flex h-10 w-full items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white focus:outline-none focus:ring-2 focus:ring-slate-950 dark:border-slate-800 dark:bg-slate-950 dark:focus:ring-slate-300"
                        value={endHour} onChange={e => setEndHour(parseInt(e.target.value, 10))}
                    >
                        {[13, 14, 15, 16, 17, 18, 19, 20].map(h => <option key={h} value={h}>{h}:00</option>)}
                    </select>
                </div>
            </div>

            <div className="space-y-4 border border-slate-200 dark:border-slate-800 p-4 rounded-lg bg-white dark:bg-slate-950">
                <div>
                    <Label className="text-base font-semibold">Dynamic Daily Lunch Blocks</Label>
                    <p className="text-xs text-slate-500 mt-1">Assign a different lunch hour for each active day.</p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {activeDays.map(day => (
                        <div key={day} className="space-y-1.5 p-2.5 bg-slate-50 dark:bg-slate-900 rounded-md border border-slate-100 dark:border-slate-800">
                            <Label htmlFor={`inst-lunch-${day}`} className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">{day}</Label>
                            <select
                                id={`inst-lunch-${day}`}
                                className="flex h-9 w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs ring-offset-white focus:outline-none focus:ring-2 focus:ring-slate-950 dark:border-slate-800 dark:bg-slate-950"
                                value={lunchMap[day] ?? 13}
                                onChange={e => updateLunchForDay(day, parseInt(e.target.value, 10))}
                            >
                                {[11, 12, 13, 14, 15].map(h => <option key={h} value={h}>{h}:00 - {h + 1}:00</option>)}
                            </select>
                        </div>
                    ))}
                </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor="inst-max-cont">Max Continuous Lectures (Fatigue Limit)</Label>
                <Input id="inst-max-cont" required type="number" min="1" max="8" value={maxContinuous} onChange={e => setMaxContinuous(e.target.value ? parseInt(e.target.value, 10) : "")} />
            </div>

            <Button disabled={isSubmitting} type="submit" className="w-full mt-4">
                {isSubmitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                Save College Settings
            </Button>
        </form>
    );
}
