"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
    User, Lock, Save, Loader2, Key, ShieldCheck, Calendar,
    Building2, Clock, Sun, Trash2, AlertTriangle, SlidersHorizontal, Users
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/utils/supabase/client";

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { InviteLinksCard } from "@/components/settings/invite-links-card";
import { MagicLinkDomainsCard } from "@/components/settings/magic-link-domains-card";

const ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIMEZONES = [
    "Asia/Kolkata",
    "UTC",
    "America/New_York",
    "America/Chicago",
    "America/Los_Angeles",
    "Europe/London",
    "Europe/Berlin",
    "Asia/Singapore",
    "Asia/Dubai",
    "Australia/Sydney",
];

const format12Hour = (hour: number) => `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}`;

export default function SettingsPage() {
    const router = useRouter();
    const [supabase] = useState(() => createClient());

    const [isMounted, setIsMounted] = useState(false);
    const [userRole, setUserRole] = useState<"admin" | "faculty" | "student">("faculty");
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [institutionId, setInstitutionId] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [isCalendarConnected, setIsCalendarConnected] = useState(false);
    const [isConnectingCalendar, setIsConnectingCalendar] = useState(false);
    const [isDisconnectingCalendar, setIsDisconnectingCalendar] = useState(false);
    const [isSavingName, setIsSavingName] = useState(false);
    const [isSavingPassword, setIsSavingPassword] = useState(false);

    // Admin institution config
    const [instDbId, setInstDbId] = useState<string | null>(null);
    const [instName, setInstName] = useState("");
    const [activeDays, setActiveDays] = useState<string[]>(["Mon", "Tue", "Wed", "Thu", "Fri"]);
    const [startHour, setStartHour] = useState(8);
    const [endHour, setEndHour] = useState(17);
    const [lunchByDay, setLunchByDay] = useState<Record<string, number>>({ Mon: 13, Tue: 13, Wed: 13, Thu: 13, Fri: 13 });
    const [timezone, setTimezone] = useState("Asia/Kolkata");
    const [groupSizesText, setGroupSizesText] = useState("");
    const [preferPeriod, setPreferPeriod] = useState<"" | "morning" | "afternoon">("");
    const [idleGapPenalty, setIdleGapPenalty] = useState("0");
    const [balanceDailyPenalty, setBalanceDailyPenalty] = useState("0");
    const [lateSlotPenalty, setLateSlotPenalty] = useState("2");
    const [maxTimeSeconds, setMaxTimeSeconds] = useState("30");
    const [randomSeed, setRandomSeed] = useState("");
    const [allowedDomains, setAllowedDomains] = useState<string[]>([]);
    const [magicLinkEnabled, setMagicLinkEnabled] = useState(false);
    const [isSavingInst, setIsSavingInst] = useState(false);

    // Delete account
    const [deleteConfirm, setDeleteConfirm] = useState("");
    const [isDeletingAccount, setIsDeletingAccount] = useState(false);
    const [showDeleteZone, setShowDeleteZone] = useState(false);

    useEffect(() => {
        const fetchUserData = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                router.replace("/login");
                return;
            }
            setEmail(user.email || "");

            const { data: profile } = await supabase
                .from("profiles")
                .select("full_name, role, institution_id")
                .eq("id", user.id)
                .single();

            if (profile) {
                setName(profile.full_name || "");
                setUserRole((profile.role as "admin" | "faculty" | "student") || "faculty");
                setInstitutionId(profile.institution_id || "Not Configured Yet");
                if (profile.institution_id) {
                    const { data: inst } = await supabase
                        .from("institutions")
                        .select("*")
                        .eq("id", profile.institution_id)
                        .single();
                    if (inst) {
                        setInstDbId(inst.id);
                        setInstName(inst.name || "");
                        const days: string[] = inst.days_active?.length ? inst.days_active : ["Mon", "Tue", "Wed", "Thu", "Fri"];
                        setActiveDays(days);
                        if (inst.time_slots?.length) {
                            setStartHour(Math.min(...inst.time_slots));
                            setEndHour(Math.max(...inst.time_slots) + 1);
                        }
                        const rawLunch = inst.lunch_slot;
                        const mappedLunch: Record<string, number> = {};
                        if (typeof rawLunch === "number") {
                            days.forEach(d => { mappedLunch[d] = rawLunch; });
                        } else if (rawLunch && typeof rawLunch === "object" && !Array.isArray(rawLunch)) {
                            days.forEach(d => {
                                const val = (rawLunch as Record<string, unknown>)[d];
                                mappedLunch[d] = typeof val === "number" ? val : 13;
                            });
                        } else {
                            days.forEach(d => { mappedLunch[d] = 13; });
                        }
                        setLunchByDay(mappedLunch);
                        setTimezone(inst.timezone || "Asia/Kolkata");

                        if (inst.group_sizes && typeof inst.group_sizes === "object" && !Array.isArray(inst.group_sizes)) {
                            const lines = Object.entries(inst.group_sizes)
                                .map(([k, v]) => `${k}=${v}`)
                                .join("\n");
                            setGroupSizesText(lines);
                        }

                        const prefs = (inst.solver_preferences && typeof inst.solver_preferences === "object" && !Array.isArray(inst.solver_preferences))
                            ? (inst.solver_preferences as Record<string, unknown>)
                            : {};
                        setPreferPeriod((prefs.prefer_period === "morning" || prefs.prefer_period === "afternoon") ? prefs.prefer_period : "");
                        setIdleGapPenalty(String(prefs.idle_gap_penalty ?? 0));
                        setBalanceDailyPenalty(String(prefs.balance_daily_load_penalty ?? 0));
                        setLateSlotPenalty(String(prefs.late_slot_penalty ?? 2));
                        setMaxTimeSeconds(String(prefs.max_time_seconds ?? 30));
                        setRandomSeed(prefs.random_seed !== undefined && prefs.random_seed !== null ? String(prefs.random_seed) : "");
                        setAllowedDomains(Array.isArray(inst.allowed_email_domains) ? inst.allowed_email_domains.filter((d: unknown): d is string => typeof d === "string") : []);
                        setMagicLinkEnabled(Boolean(inst.magic_link_enabled));
                    }
                }
            }

            try {
                const statusRes = await fetch("/api/calendar/status");
                if (statusRes.ok) {
                    const statusData = await statusRes.json();
                    setIsCalendarConnected(Boolean(statusData.connected));
                }
            } catch {
                // ignore transient network failure
            }

            setIsMounted(true);
        };
        void fetchUserData();
    }, [router, supabase]);

    const handleUpdateName = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) {
            toast.warning("Name cannot be empty.");
            return;
        }
        setIsSavingName(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Not logged in");
            const { error } = await supabase.from("profiles").update({ full_name: trimmed }).eq("id", user.id);
            if (error) throw error;
            setName(trimmed);
            toast.success("Profile name updated.");
        } catch (err: unknown) {
            toast.error((err instanceof Error ? err.message : "") || "Failed to update profile.");
        } finally {
            setIsSavingName(false);
        }
    };

    const handleUpdatePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (newPassword.length < 8) {
            toast.warning("Password must be at least 8 characters.");
            return;
        }
        if (newPassword !== confirmPassword) {
            toast.warning("Passwords do not match.");
            return;
        }
        setIsSavingPassword(true);
        try {
            const { error } = await supabase.auth.updateUser({ password: newPassword });
            if (error) throw error;
            toast.success("Password updated successfully.");
            setNewPassword("");
            setConfirmPassword("");
        } catch (err: unknown) {
            toast.error((err instanceof Error ? err.message : "") || "Failed to update password.");
        } finally {
            setIsSavingPassword(false);
        }
    };

    const parseGroupSizes = (): Record<string, number> => {
        const result: Record<string, number> = {};
        const lines = groupSizesText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        for (const line of lines) {
            const eqIdx = line.indexOf("=");
            if (eqIdx === -1) throw new Error(`Invalid group size entry '${line}'. Use format GROUP=COUNT.`);
            const group = line.slice(0, eqIdx).trim();
            const rawCount = line.slice(eqIdx + 1).trim();
            if (!group || !/^\d+$/.test(rawCount)) {
                throw new Error(`Invalid group size entry '${line}'. Use format GROUP=COUNT (non-negative integer).`);
            }
            result[group] = parseInt(rawCount, 10);
        }
        return result;
    };

    const handleSaveInstitution = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!instDbId || userRole !== "admin") return;
        setIsSavingInst(true);
        try {
            const trimmedName = instName.trim();
            if (!trimmedName) throw new Error("Institution name is required.");
            if (activeDays.length === 0) throw new Error("Select at least one active day.");
            if (startHour >= endHour) throw new Error("Start hour must be before end hour.");

            const timeSlots: number[] = [];
            for (let h = startHour; h < endHour; h++) timeSlots.push(h);

            const normalizedLunch: Record<string, number> = {};
            activeDays.forEach(d => {
                const raw = lunchByDay[d] ?? 13;
                normalizedLunch[d] = Math.min(Math.max(raw, startHour), endHour - 1);
            });

            const groupSizes = parseGroupSizes();
            const parsedMaxTime = Math.min(60, Math.max(1, parseFloat(maxTimeSeconds) || 30));
            const solverPreferences: Record<string, unknown> = {
                prefer_period: preferPeriod || null,
                idle_gap_penalty: Math.max(0, parseInt(idleGapPenalty, 10) || 0),
                balance_daily_load_penalty: Math.max(0, parseInt(balanceDailyPenalty, 10) || 0),
                late_slot_penalty: Math.max(0, parseInt(lateSlotPenalty, 10) || 0),
                max_time_seconds: parsedMaxTime,
                random_seed: randomSeed.trim() ? Math.max(0, parseInt(randomSeed.trim(), 10) || 0) : null,
            };

            const { error } = await supabase
                .from("institutions")
                .update({
                    name: trimmedName,
                    days_active: activeDays,
                    time_slots: timeSlots,
                    lunch_slot: normalizedLunch,
                    timezone,
                    group_sizes: groupSizes,
                    solver_preferences: solverPreferences,
                })
                .eq("id", instDbId);
            if (error) throw error;

            setLunchByDay(normalizedLunch);
            toast.success("Institution & solver settings saved.");
        } catch (err: unknown) {
            toast.error("Failed to save institution", { description: err instanceof Error ? err.message : "Unknown error" });
        } finally {
            setIsSavingInst(false);
        }
    };

    const handleConnectGoogle = async () => {
        setIsConnectingCalendar(true);
        try {
            const redirectTo = `${window.location.origin}/auth/callback?next=/dashboard/settings`;
            const options = {
                scopes: "https://www.googleapis.com/auth/calendar.events",
                redirectTo,
                queryParams: { access_type: "offline", prompt: "consent" },
            };
            // Prefer linkIdentity so existing email/password accounts aren't replaced
            const authWithLink = supabase.auth as unknown as {
                linkIdentity?: (params: { provider: "google"; options: typeof options }) => Promise<{ error: Error | null }>;
            };
            const { error } = typeof authWithLink.linkIdentity === "function"
                ? await authWithLink.linkIdentity({ provider: "google", options })
                : await supabase.auth.signInWithOAuth({ provider: "google", options });

            if (error) {
                toast.error("Failed to connect Google Calendar", { description: error.message });
                setIsConnectingCalendar(false);
            }
        } catch (err: unknown) {
            toast.error("Failed to connect Google Calendar", {
                description: err instanceof Error ? err.message : "Unknown error",
            });
            setIsConnectingCalendar(false);
        }
    };

    const handleDisconnectGoogle = async () => {
        setIsDisconnectingCalendar(true);
        try {
            const res = await fetch("/api/calendar/disconnect", { method: "POST" });
            if (!res.ok) throw new Error("Disconnect failed");
            setIsCalendarConnected(false);
            toast.success("Google Calendar disconnected.");
        } catch (err: unknown) {
            toast.error("Failed to disconnect", { description: err instanceof Error ? err.message : "Unknown error" });
        } finally {
            setIsDisconnectingCalendar(false);
        }
    };

    const handleDeleteAccount = async () => {
        if (deleteConfirm !== "DELETE") { toast.warning("Type DELETE to confirm."); return; }
        setIsDeletingAccount(true);
        try {
            const res = await fetch("/api/account", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ confirm: "DELETE" }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error ?? "Deletion failed");
            await supabase.auth.signOut();
            toast.success("Account permanently deleted.");
            router.replace("/login");
        } catch (err: unknown) {
            toast.error("Deletion failed", { description: err instanceof Error ? err.message : "Unknown error" });
            setIsDeletingAccount(false);
        }
    };

    if (!isMounted) {
        return (
            <div className="flex h-[60vh] w-full items-center justify-center">
                <Loader2 className="text-muted-foreground size-6 animate-spin" />
            </div>
        );
    }

    const isAdmin = userRole === "admin";

    return (
        <div className="mx-auto max-w-4xl space-y-6 pb-10">
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold tracking-tight">
                    {isAdmin ? "Admin Settings" : "Account Settings"}
                </h1>
                <p className="text-muted-foreground text-sm">
                    {isAdmin
                        ? "Manage your account, institution configuration, solver tuning, and integrations."
                        : "Manage your profile name and password."}
                </p>
            </div>

            {/* Profile + Security */}
            <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
                <Card className="shadow-xs">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base font-semibold">
                            <User className="text-muted-foreground size-4" />
                            Profile
                        </CardTitle>
                        <CardDescription>Your personal account details.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleUpdateName} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="settings-name">Full Name</Label>
                                <Input id="settings-name" value={name} onChange={e => setName(e.target.value)} required />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="settings-email">Email</Label>
                                <Input id="settings-email" value={email} disabled className="bg-muted/50 opacity-80" />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="settings-inst-id">Institution ID</Label>
                                <Input id="settings-inst-id" value={institutionId} disabled className="bg-muted/50 font-mono text-xs opacity-80" />
                            </div>
                            <Button type="submit" disabled={isSavingName} className="w-full">
                                {isSavingName ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
                                Save Profile
                            </Button>
                        </form>
                    </CardContent>
                </Card>

                <Card className="shadow-xs">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base font-semibold">
                            <Lock className="text-muted-foreground size-4" />
                            Security
                        </CardTitle>
                        <CardDescription>Update your password (minimum 8 characters).</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleUpdatePassword} className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="settings-new-pw">New Password</Label>
                                <Input
                                    id="settings-new-pw"
                                    type="password"
                                    autoComplete="new-password"
                                    value={newPassword}
                                    onChange={e => setNewPassword(e.target.value)}
                                    minLength={8}
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="settings-confirm-pw">Confirm New Password</Label>
                                <Input
                                    id="settings-confirm-pw"
                                    type="password"
                                    autoComplete="new-password"
                                    value={confirmPassword}
                                    onChange={e => setConfirmPassword(e.target.value)}
                                    minLength={8}
                                    required
                                />
                            </div>
                            <Button type="submit" disabled={isSavingPassword} className="w-full">
                                {isSavingPassword ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Key className="mr-2 size-4" />}
                                Update Password
                            </Button>
                        </form>
                    </CardContent>
                </Card>
            </div>

            {isAdmin && instDbId && (
                <>
                    {/* Institution, Group Sizes & Solver Preferences */}
                    <Card className="shadow-xs">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                <Building2 className="text-muted-foreground size-4" />
                                Institution &amp; Solver Configuration
                            </CardTitle>
                            <CardDescription>
                                Working days, hours, per-day lunch slots, timezone, room capacity group sizes, and soft optimization preferences.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSaveInstitution} className="space-y-6">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="settings-inst-name">Institution Name</Label>
                                        <Input id="settings-inst-name" value={instName} onChange={e => setInstName(e.target.value)} required />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="settings-tz">Timezone</Label>
                                        <select
                                            id="settings-tz"
                                            value={timezone}
                                            onChange={e => setTimezone(e.target.value)}
                                            className="border-input bg-background flex h-9 w-full rounded-md border px-3 py-1 text-sm focus:ring-2 focus:ring-ring focus:outline-none"
                                        >
                                            {TIMEZONES.map(tz => <option key={tz} value={tz}>{tz}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label className="flex items-center gap-2"><Sun className="text-muted-foreground size-4" /> Active Days</Label>
                                    <div className="flex flex-wrap gap-2">
                                        {ALL_DAYS.map(day => {
                                            const active = activeDays.includes(day);
                                            return (
                                                <button
                                                    type="button"
                                                    key={day}
                                                    aria-pressed={active}
                                                    onClick={() => {
                                                        if (active) {
                                                            setActiveDays(prev => prev.filter(d => d !== day));
                                                        } else {
                                                            setActiveDays(prev => [...prev, day]);
                                                            setLunchByDay(prev => ({
                                                                ...prev,
                                                                [day]: prev[day] ?? Math.min(Math.max(13, startHour), Math.max(startHour, endHour - 1)),
                                                            }));
                                                        }
                                                    }}
                                                    className={`rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${active
                                                        ? "bg-primary text-primary-foreground border-primary"
                                                        : "bg-background text-muted-foreground border-input hover:text-foreground"
                                                        }`}
                                                >
                                                    {day}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="settings-start-hour" className="flex items-center gap-1.5"><Clock className="text-muted-foreground size-4" /> Start Hour</Label>
                                        <select
                                            id="settings-start-hour"
                                            value={startHour}
                                            onChange={e => setStartHour(parseInt(e.target.value, 10))}
                                            className="border-input bg-background flex h-9 w-full rounded-md border px-3 py-1 text-sm focus:ring-2 focus:ring-ring focus:outline-none"
                                        >
                                            {[6, 7, 8, 9, 10, 11].map(h => <option key={h} value={h}>{format12Hour(h)}</option>)}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="settings-end-hour">End Hour</Label>
                                        <select
                                            id="settings-end-hour"
                                            value={endHour}
                                            onChange={e => setEndHour(parseInt(e.target.value, 10))}
                                            className="border-input bg-background flex h-9 w-full rounded-md border px-3 py-1 text-sm focus:ring-2 focus:ring-ring focus:outline-none"
                                        >
                                            {[13, 14, 15, 16, 17, 18, 19, 20, 21].map(h => <option key={h} value={h}>{format12Hour(h)}</option>)}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <Label>Per-Day Lunch Slots</Label>
                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                        {activeDays.map(day => (
                                            <div key={day} className="space-y-1">
                                                <Label htmlFor={`settings-lunch-${day}`} className="text-muted-foreground text-xs">{day}</Label>
                                                <select
                                                    id={`settings-lunch-${day}`}
                                                    value={lunchByDay[day] ?? 13}
                                                    onChange={e => setLunchByDay(prev => ({ ...prev, [day]: parseInt(e.target.value, 10) }))}
                                                    className="border-input bg-background flex h-9 w-full rounded-md border px-2 py-1 text-xs focus:ring-2 focus:ring-ring focus:outline-none"
                                                >
                                                    {Array.from({ length: Math.max(1, endHour - startHour) }, (_, i) => startHour + i).map(h => (
                                                        <option key={h} value={h}>{format12Hour(h)}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-2 border-t pt-4">
                                    <Label htmlFor="settings-group-sizes" className="flex items-center gap-2">
                                        <Users className="text-muted-foreground size-4" />
                                        Group Sizes for Room Capacity (one per line: <code className="font-mono text-xs">GROUP=COUNT</code>)
                                    </Label>
                                    <Textarea
                                        id="settings-group-sizes"
                                        rows={4}
                                        value={groupSizesText}
                                        onChange={e => setGroupSizesText(e.target.value)}
                                        placeholder={"SY-A=60\nSY-B=55\nSY-A1=30"}
                                        className="font-mono text-xs"
                                    />
                                </div>

                                <div className="space-y-3 border-t pt-4">
                                    <Label className="flex items-center gap-2 text-sm font-medium">
                                        <SlidersHorizontal className="text-muted-foreground size-4" />
                                        Solver Optimization Preferences
                                    </Label>
                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                        <div className="space-y-1.5">
                                            <Label htmlFor="pref-period" className="text-xs">Preferred Period</Label>
                                            <select
                                                id="pref-period"
                                                value={preferPeriod}
                                                onChange={e => setPreferPeriod(e.target.value as "" | "morning" | "afternoon")}
                                                className="border-input bg-background flex h-9 w-full rounded-md border px-2 py-1 text-xs focus:ring-2 focus:ring-ring focus:outline-none"
                                            >
                                                <option value="">No preference</option>
                                                <option value="morning">Morning</option>
                                                <option value="afternoon">Afternoon</option>
                                            </select>
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="pref-gap" className="text-xs">Idle Gap Penalty</Label>
                                            <Input id="pref-gap" type="number" min="0" max="10000" value={idleGapPenalty} onChange={e => setIdleGapPenalty(e.target.value)} />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="pref-balance" className="text-xs">Daily Balance Penalty</Label>
                                            <Input id="pref-balance" type="number" min="0" max="10000" value={balanceDailyPenalty} onChange={e => setBalanceDailyPenalty(e.target.value)} />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="pref-late" className="text-xs">Late Slot Penalty</Label>
                                            <Input id="pref-late" type="number" min="0" max="10000" value={lateSlotPenalty} onChange={e => setLateSlotPenalty(e.target.value)} />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="pref-time" className="text-xs">Max Solve Time (s)</Label>
                                            <Input id="pref-time" type="number" min="1" max="60" value={maxTimeSeconds} onChange={e => setMaxTimeSeconds(e.target.value)} />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="pref-seed" className="text-xs">Random Seed (Optional)</Label>
                                            <Input id="pref-seed" type="number" min="0" placeholder="Auto" value={randomSeed} onChange={e => setRandomSeed(e.target.value)} />
                                        </div>
                                    </div>
                                </div>

                                <Button type="submit" disabled={isSavingInst} className="w-full sm:w-auto">
                                    {isSavingInst ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}
                                    Save Institution &amp; Solver Settings
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    {/* Google Calendar OAuth Integration */}
                    <Card className="shadow-xs">
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base font-semibold">
                                <Calendar className="text-muted-foreground size-4" />
                                Google Calendar Integration
                            </CardTitle>
                            <CardDescription>
                                Link your Google account to sync active timetables directly to Google Calendar with automatic token refresh.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {isCalendarConnected ? (
                                <div className="bg-muted/30 flex items-center gap-3 rounded-lg border p-4 text-sm">
                                    <ShieldCheck className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    <div>
                                        <p className="font-medium">Google Calendar is connected.</p>
                                        <p className="text-muted-foreground mt-0.5 text-xs">Use &quot;Push to Google Calendar&quot; in the Timetable export menu to sync.</p>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-muted/30 text-muted-foreground space-y-1.5 rounded-lg border p-4 text-xs">
                                    <p className="text-foreground font-medium">Prerequisites for Google Calendar Sync:</p>
                                    <ol className="list-decimal space-y-1 pl-4">
                                        <li>Enable Google Calendar API and Google OAuth provider in your auth settings.</li>
                                        <li>Set <code className="font-mono text-foreground">GOOGLE_CLIENT_ID</code> and <code className="font-mono text-foreground">GOOGLE_CLIENT_SECRET</code> on the server for offline refresh.</li>
                                        <li>Add redirect URI: <code className="font-mono text-foreground">{typeof window !== "undefined" ? `${window.location.origin}/auth/callback` : "/auth/callback"}</code></li>
                                    </ol>
                                </div>
                            )}
                            <div className="flex flex-wrap gap-3">
                                <Button
                                    variant="outline"
                                    disabled={isConnectingCalendar}
                                    onClick={handleConnectGoogle}
                                >
                                    {isConnectingCalendar ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Calendar className="mr-2 size-4" />}
                                    {isCalendarConnected ? "Reconnect Google Account" : "Connect Google Calendar"}
                                </Button>
                                {isCalendarConnected && (
                                    <Button
                                        variant="outline"
                                        className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                                        disabled={isDisconnectingCalendar}
                                        onClick={handleDisconnectGoogle}
                                    >
                                        {isDisconnectingCalendar ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                                        Disconnect
                                    </Button>
                                )}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Role-Locked Invite Links (Admin only) */}
                    {isAdmin && <InviteLinksCard />}

                    {/* Domain-Verified Magic Links (Admin only) */}
                    {isAdmin && (
                        <MagicLinkDomainsCard
                            institutionId={instDbId}
                            initialDomains={allowedDomains}
                            initialEnabled={magicLinkEnabled}
                        />
                    )}

                    {/* Danger Zone (Admin only) */}
                    <Card className="border-destructive/30 bg-destructive/5 shadow-xs">
                        <CardHeader>
                            <CardTitle className="text-destructive flex items-center gap-2 text-base font-semibold">
                                <Trash2 className="size-4" />
                                Danger Zone
                            </CardTitle>
                            <CardDescription>
                                Permanently delete your account and all associated institution data. This action is <strong className="text-foreground">irreversible</strong>.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {!showDeleteZone ? (
                                <Button
                                    variant="outline"
                                    className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                                    onClick={() => setShowDeleteZone(true)}
                                >
                                    <Trash2 className="mr-2 size-4" />
                                    Delete Institution &amp; Account
                                </Button>
                            ) : (
                                <div className="space-y-4">
                                    <div className="border-destructive/30 bg-background flex items-start gap-3 rounded-lg border p-4 text-sm">
                                        <AlertTriangle className="text-destructive mt-0.5 size-4 shrink-0" />
                                        <div>
                                            <p className="font-medium">This will permanently delete:</p>
                                            <ul className="text-muted-foreground mt-1 list-disc space-y-0.5 pl-4 text-xs">
                                                <li>Your admin account and all linked faculty/student accounts</li>
                                                <li>All rooms, faculty, workloads, substitutions, and timetables</li>
                                                <li>The entire institution record</li>
                                            </ul>
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="settings-delete-confirm" className="font-medium">
                                            Type <span className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">DELETE</span> to confirm
                                        </Label>
                                        <Input
                                            id="settings-delete-confirm"
                                            placeholder="DELETE"
                                            value={deleteConfirm}
                                            onChange={e => setDeleteConfirm(e.target.value)}
                                            className="font-mono"
                                        />
                                    </div>
                                    <div className="flex gap-3">
                                        <Button variant="outline" onClick={() => { setShowDeleteZone(false); setDeleteConfirm(""); }} className="flex-1">
                                            Cancel
                                        </Button>
                                        <Button
                                            variant="destructive"
                                            disabled={deleteConfirm !== "DELETE" || isDeletingAccount}
                                            onClick={handleDeleteAccount}
                                            className="flex-1"
                                        >
                                            {isDeletingAccount ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Trash2 className="mr-2 size-4" />}
                                            Permanently Delete Everything
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </>
            )}
        </div>
    );
}
