"use client";

import { useState } from "react";
import { Globe, Loader2, Mail, Plus, Save, X } from "lucide-react";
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
import { Switch } from "@/components/ui/switch";
import { validateAllowedDomainInput } from "@/lib/domains";
import { createClient } from "@/utils/supabase/client";

export interface MagicLinkDomainsCardProps {
  readonly institutionId: string | null;
  readonly initialDomains: readonly string[];
  readonly initialEnabled: boolean;
}

export function MagicLinkDomainsCard({
  institutionId,
  initialDomains,
  initialEnabled,
}: MagicLinkDomainsCardProps) {
  const [supabase] = useState(() => createClient());
  const [domains, setDomains] = useState<string[]>([...initialDomains]);
  const [enabled, setEnabled] = useState<boolean>(initialEnabled);
  const [draft, setDraft] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const handleAddDomain = () => {
    setInputError(null);
    const result = validateAllowedDomainInput(draft);
    if (!result.ok) {
      setInputError(result.error);
      return;
    }
    if (domains.includes(result.domain)) {
      setInputError(`"${result.domain}" is already added.`);
      return;
    }
    setDomains((prev) => [...prev, result.domain]);
    setDraft("");
  };

  const handleRemoveDomain = (domain: string) => {
    const next = domains.filter((d) => d !== domain);
    setDomains(next);
    if (next.length === 0 && enabled) {
      setEnabled(false);
    }
  };

  const handleSave = async () => {
    if (!institutionId) {
      toast.error("Institution workspace not found.");
      return;
    }
    if (enabled && domains.length === 0) {
      setInputError("Add at least one institutional email domain before enabling magic links.");
      return;
    }

    setIsSaving(true);
    setInputError(null);
    try {
      const { error } = await supabase
        .from("institutions")
        .update({
          allowed_email_domains: domains,
          magic_link_enabled: enabled,
        })
        .eq("id", institutionId);

      if (error) {
        toast.error("Could not save magic-link settings", {
          description: error.message,
        });
        return;
      }

      toast.success("Magic-link settings saved", {
        description: enabled
          ? `Allowed domains: ${domains.join(", ")}`
          : "Domain-verified magic links are disabled.",
      });
    } catch {
      toast.error("Unexpected error while saving magic-link settings.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Mail className="size-4 text-primary" />
              Domain-Verified Magic Links
            </CardTitle>
            <CardDescription className="mt-1">
              Allow passwordless sign-in exclusively for email addresses matching your
              institution&apos;s domain(s). Public free-mail domains are blocked automatically.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2.5 pt-0.5">
            <Label htmlFor="magic-link-toggle" className="text-xs font-medium text-muted-foreground">
              {enabled ? "Enabled" : "Disabled"}
            </Label>
            <Switch
              id="magic-link-toggle"
              checked={enabled}
              disabled={domains.length === 0}
              onCheckedChange={setEnabled}
            />
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="allowed-domain-input">Add Institutional Domain</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="allowed-domain-input"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (inputError) setInputError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddDomain();
                }
              }}
              placeholder="e.g. college.edu"
              className="flex-1"
            />
            <Button type="button" variant="secondary" onClick={handleAddDomain} className="shrink-0">
              <Plus className="mr-1.5 size-4" />
              Add Domain
            </Button>
          </div>
          {inputError && <p className="text-xs text-destructive">{inputError}</p>}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Allowed Domains ({domains.length})
          </p>
          {domains.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
              No institutional domains configured yet. Add a domain above to enable magic links.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {domains.map((domain) => (
                <Badge key={domain} variant="secondary" className="gap-1.5 py-1 pr-1.5 pl-2.5">
                  <Globe className="size-3 text-primary" />
                  <span>{domain}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${domain}`}
                    onClick={() => handleRemoveDomain(domain)}
                    className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-border pt-4">
          <Button type="button" onClick={() => void handleSave()} disabled={isSaving || !institutionId}>
            {isSaving ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="mr-2 size-4" />
                Save Domain Settings
              </>
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
