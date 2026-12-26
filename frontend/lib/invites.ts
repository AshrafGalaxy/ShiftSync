import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

export const INVITE_ROLES = ["faculty", "student"] as const;
export type InviteRole = (typeof INVITE_ROLES)[number];

export const INVITE_EXPIRY_OPTIONS = ["24h", "7d", "30d"] as const;
export type InviteExpiryOption = (typeof INVITE_EXPIRY_OPTIONS)[number];

export const INVITE_EXPIRY_HOURS: Record<InviteExpiryOption, number> = {
  "24h": 24,
  "7d": 24 * 7,
  "30d": 24 * 30,
};

export type InviteStatus = "active" | "revoked" | "expired" | "exhausted";

export const CreateInviteSchema = z.object({
  role: z.enum(INVITE_ROLES, {
    message: "Invite role must be faculty or student.",
  }),
  expiresIn: z.enum(INVITE_EXPIRY_OPTIONS).default("7d"),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(254)
    .optional()
    .or(z.literal("")),
  batchGroup: z.string().trim().max(80).optional().or(z.literal("")),
  maxUses: z.number().int().min(1).max(500).optional(),
});

export const AcceptInviteSchema = z.object({
  token: z.string().trim().min(20, "Invalid invite link.").max(200, "Invalid invite link."),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
  email: z.string().trim().email("Please enter a valid email address.").max(254),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
});

export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashInviteToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function computeInviteExpiresAt(
  option: InviteExpiryOption,
  now: Date = new Date()
): string {
  const hours = INVITE_EXPIRY_HOURS[option];
  return new Date(now.getTime() + hours * 3_600_000).toISOString();
}

export function computeInviteStatus(
  invite: {
    readonly revoked_at: string | null;
    readonly expires_at: string;
    readonly uses_count: number;
    readonly max_uses: number;
  },
  nowMs: number = Date.now()
): InviteStatus {
  if (invite.revoked_at) return "revoked";
  if (new Date(invite.expires_at).getTime() <= nowMs) return "expired";
  if (invite.uses_count >= invite.max_uses) return "exhausted";
  return "active";
}

export function buildInviteUrl(baseUrl: string, rawToken: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `${cleanBase}/invite/${encodeURIComponent(rawToken)}`;
}
