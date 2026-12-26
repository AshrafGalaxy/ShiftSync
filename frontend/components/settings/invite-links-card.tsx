"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface InviteRow {
  readonly id: string;
  readonly role: "faculty" | "student";
  readonly email: string | null;
  readonly batch_group: string | null;
  readonly max_uses: number;
  readonly uses_count: number;
  readonly expires_at: string;
  readonly revoked_at: string | null;
  readonly created_at: string;
  readonly status: "active" | "revoked" | "expired" | "exhausted";
}

function statusBadgeProps(status: InviteRow["status"]): {
  label: string;
  className: string;
} {
  switch (status) {
    case "active":
      return {
        label: "Active",
        className:
          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
      };
    case "exhausted":
      return {
        label: "Used",
        className: "border-primary/30 bg-primary/10 text-primary",
      };
    case "expired":
      return {
        label: "Expired",
        className:
          "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      };
    case "revoked":
      return {
        label: "Revoked",
        className: "border-border bg-muted text-muted-foreground",
      };
  }
}

export function InviteLinksCard() {
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const [role, setRole] = useState<"faculty" | "student">("faculty");
  const [expiresIn, setExpiresIn] = useState<"24h" | "7d" | "30d">("7d");
  const [email, setEmail] = useState("");
  const [batchGroup, setBatchGroup] = useState("");
  const [maxUses, setMaxUses] = useState("1");

  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadInvites = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/invites");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Failed to load invite links", {
          description: typeof data.error === "string" ? data.error : "Please try again.",
        });
        return;
      }
      setInvites(Array.isArray(data.invites) ? (data.invites as InviteRow[]) : []);
    } catch {
      toast.error("Network error while loading invite links.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/invites")
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          toast.error("Failed to load invite links", {
            description: typeof data.error === "string" ? data.error : "Please try again.",
          });
          return;
        }
        setInvites(Array.isArray(data.invites) ? (data.invites as InviteRow[]) : []);
      })
      .catch(() => {
        if (!cancelled) toast.error("Network error while loading invite links.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    setCreatedUrl(null);
    setCopied(false);

    const trimmedEmail = email.trim();
    const parsedMaxUses = trimmedEmail ? 1 : Number(maxUses) || 1;

    try {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          expiresIn,
          email: trimmedEmail || undefined,
          batchGroup: role === "student" ? batchGroup.trim() || undefined : undefined,
          maxUses: parsedMaxUses,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Could not create invite", {
          description: typeof data.error === "string" ? data.error : "Please check your inputs.",
        });
        return;
      }

      if (typeof data.inviteUrl === "string") {
        setCreatedUrl(data.inviteUrl);
      }
      setEmail("");
      setBatchGroup("");
      setMaxUses("1");
      toast.success("Invite link created", {
        description: "Copy the link now — raw tokens are never stored.",
      });
      await loadInvites();
    } catch {
      toast.error("Network error while creating invite link.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!createdUrl) return;
    try {
      await navigator.clipboard.writeText(createdUrl);
      setCopied(true);
      toast.success("Invite link copied to clipboard.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy link automatically. Select and copy it manually.");
    }
  };

  const handleRevoke = async (id: string) => {
    setRevokingId(id);
    try {
      const res = await fetch(`/api/invites/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Could not revoke invite", {
          description: typeof data.error === "string" ? data.error : "Please try again.",
        });
        return;
      }
      toast.success("Invite link revoked.");
      setInvites((prev) =>
        prev.map((row) =>
          row.id === id
            ? { ...row, revoked_at: data.revoked_at ?? new Date().toISOString(), status: "revoked" }
            : row
        )
      );
    } catch {
      toast.error("Network error while revoking invite link.");
    } finally {
      setRevokingId(null);
    }
  };

  const emailLocked = email.trim().length > 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Link2 className="size-4 text-primary" />
              Role-Locked Invite Links
            </CardTitle>
            <CardDescription className="mt-1">
              Onboard faculty and students with hashed, expiring invitation links. Admin accounts
              cannot be created via invite links.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadInvites()}
            disabled={isLoading}
          >
            <RefreshCw className={`mr-1.5 size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Create invite form */}
        <form onSubmit={handleCreate} className="space-y-4 rounded-xl border border-border bg-muted/30 p-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Locked Role</Label>
              <select
                id="invite-role"
                value={role}
                onChange={(e) => setRole(e.target.value === "student" ? "student" : "faculty")}
                className="border-input bg-background ring-offset-background focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm focus-visible:ring-2 focus-visible:outline-none"
              >
                <option value="faculty">Faculty</option>
                <option value="student">Student</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-expiry">Expires In</Label>
              <select
                id="invite-expiry"
                value={expiresIn}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "24h" || val === "7d" || val === "30d") setExpiresIn(val);
                }}
                className="border-input bg-background ring-offset-background focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm focus-visible:ring-2 focus-visible:outline-none"
              >
                <option value="24h">24 hours</option>
                <option value="7d">7 days</option>
                <option value="30d">30 days</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Email Lock (optional)</Label>
              <Input
                id="invite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@college.edu"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-uses">Max Uses</Label>
              <Input
                id="invite-uses"
                type="number"
                min={1}
                max={500}
                value={emailLocked ? "1" : maxUses}
                onChange={(e) => setMaxUses(e.target.value)}
                disabled={emailLocked}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            {role === "student" ? (
              <div className="w-full space-y-1.5 sm:max-w-xs">
                <Label htmlFor="invite-batch">Batch Group (optional)</Label>
                <Input
                  id="invite-batch"
                  value={batchGroup}
                  onChange={(e) => setBatchGroup(e.target.value)}
                  placeholder="e.g. CSE-3A"
                  maxLength={80}
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                {emailLocked
                  ? "Email-locked invites are automatically limited to a single use."
                  : "Leave email blank to share a reusable link up to Max Uses."}
              </p>
            )}

            <Button type="submit" disabled={isCreating}>
              {isCreating ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="mr-2 size-4" />
                  Create Invite Link
                </>
              )}
            </Button>
          </div>
        </form>

        {/* One-time raw URL banner */}
        {createdUrl && (
          <div className="rounded-xl border border-primary/35 bg-accent/50 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <ShieldCheck className="size-4" />
              Copy your invite link now — this raw URL is only shown once.
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                readOnly
                value={createdUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="bg-background text-xs"
              />
              <Button type="button" variant="secondary" onClick={() => void handleCopy()} className="shrink-0">
                {copied ? (
                  <>
                    <Check className="mr-1.5 size-4 text-emerald-600 dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="mr-1.5 size-4" />
                    Copy Link
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* Active & historical invites list */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Issued Invitations ({invites.length})
            </h4>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center rounded-xl border border-dashed border-border py-8 text-xs text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              Loading invitations...
            </div>
          ) : invites.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
              No invite links created yet. Use the form above to invite faculty or students.
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {invites.map((row) => {
                const badge = statusBadgeProps(row.status);
                const expiryText = new Date(row.expires_at).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                });
                return (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-3 bg-card px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary" className="capitalize">
                          {row.role}
                        </Badge>
                        <Badge variant="outline" className={badge.className}>
                          {badge.label}
                        </Badge>
                        {row.batch_group && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                            {row.batch_group}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-muted-foreground">
                        {row.email ? `Locked to ${row.email}` : "Open link (anyone with URL)"}
                        {" · "}
                        <span className="tabular-nums">
                          {row.uses_count}/{row.max_uses} used
                        </span>
                        {" · "}
                        Expires {expiryText}
                      </p>
                    </div>

                    {row.status === "active" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={revokingId === row.id}
                        onClick={() => void handleRevoke(row.id)}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive shrink-0"
                      >
                        {revokingId === row.id ? (
                          <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="mr-1.5 size-3.5" />
                        )}
                        Revoke
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
