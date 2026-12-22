import { NextRequest, NextResponse } from "next/server";
import nodemailer, { type Transporter } from "nodemailer";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
    checkRateLimit,
    escapeHtml,
    hasHeaderControlChars,
    verifySameOrigin,
} from "@/lib/security";

// ── Validation Schema ──────────────────────────────────────────────────────

const EmailTypeSchema = z.enum([
    "substitute_request",
    "substitute_accepted",
    "substitute_declined",
    "timetable_generated",
]);

type EmailType = z.infer<typeof EmailTypeSchema>;

const EmailRequestSchema = z.object({
    recipientProfileId: z.string().uuid(),
    subject: z
        .string()
        .trim()
        .min(1)
        .max(200)
        .refine((s) => !hasHeaderControlChars(s), "Invalid subject header characters"),
    type: EmailTypeSchema,
    payload: z.record(z.string(), z.string().max(500)).default({}),
});

// ── Pooled Transporter (Gmail SMTP) ────────────────────────────────────────

let cachedTransporter: { key: string; transporter: Transporter } | null = null;

function getTransporter(): { user: string; transporter: Transporter } {
    const user = process.env.GMAIL_USER;
    const pass = process.env.GMAIL_APP_PASSWORD;

    if (!user || !pass) {
        throw new Error("Email delivery is not configured.");
    }

    const key = `${user}:${pass.length}`;
    if (cachedTransporter && cachedTransporter.key === key) {
        return { user, transporter: cachedTransporter.transporter };
    }

    const transporter = nodemailer.createTransport({
        service: "gmail",
        pool: true,
        maxConnections: 3,
        maxMessages: 100,
        auth: { user, pass },
    });

    cachedTransporter = { key, transporter };
    return { user, transporter };
}

// ── HTML Templates (all dynamic fields HTML-escaped) ───────────────────────

function baseTemplate(title: string, body: string): string {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; padding: 0; background: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
  .wrapper { max-width: 560px; margin: 40px auto; background: #fff; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 24px rgba(0,0,0,.08); }
  .header { background: linear-gradient(135deg, #6d28d9, #4f46e5); padding: 32px 40px; }
  .header h1 { margin: 0; color: #fff; font-size: 22px; font-weight: 700; letter-spacing: -.3px; }
  .header p { margin: 6px 0 0; color: rgba(255,255,255,.75); font-size: 13px; }
  .body { padding: 32px 40px; }
  .slot-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px 20px; margin: 20px 0; }
  .slot-card .row { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 14px; }
  .slot-card .row:last-child { margin-bottom: 0; }
  .slot-card .label { color: #64748b; font-weight: 500; }
  .slot-card .value { color: #0f172a; font-weight: 600; }
  .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
  .badge-amber { background: #fef3c7; color: #92400e; }
  .badge-green { background: #d1fae5; color: #065f46; }
  .badge-red { background: #fee2e2; color: #991b1b; }
  .footer { border-top: 1px solid #f1f5f9; padding: 20px 40px; text-align: center; }
  .footer p { color: #94a3b8; font-size: 12px; margin: 0; }
  h2 { color: #0f172a; font-size: 18px; margin: 0 0 8px; }
  p { color: #334155; line-height: 1.6; font-size: 14px; }
</style>
</head>
<body>
<div class="wrapper">
  <div class="header">
    <h1>ShiftSync</h1>
    <p>Intelligent Timetable Management</p>
  </div>
  <div class="body">${body}</div>
  <div class="footer"><p>This is an automated message from ShiftSync. Do not reply to this email.</p></div>
</div>
</body>
</html>`;
}

function substituteRequestTemplate(p: Record<string, string>): string {
    const divisionRow = p.division
        ? `<div class="row"><span class="label">Division</span><span class="value">${escapeHtml(p.division)}</span></div>`
        : "";
    return baseTemplate(
        "Substitute Request",
        `
<h2>Substitute Request</h2>
<p>Hi <strong>${escapeHtml(p.recipientName)}</strong>,</p>
<p><strong>${escapeHtml(p.requesterName)}</strong> is unable to take a class and has requested you as a substitute. Please check the details below and respond via the ShiftSync Faculty Portal.</p>
<div class="slot-card">
  <div class="row"><span class="label">Subject</span><span class="value">${escapeHtml(p.subject)}</span></div>
  <div class="row"><span class="label">Day</span><span class="value">${escapeHtml(p.day)}</span></div>
  <div class="row"><span class="label">Time Slot</span><span class="value">${escapeHtml(p.timeSlot)}</span></div>
  <div class="row"><span class="label">Room</span><span class="value">${escapeHtml(p.room)}</span></div>
  ${divisionRow}
  <div class="row"><span class="label">Status</span><span class="badge badge-amber">Pending Response</span></div>
</div>
<p>Please open the <strong>ShiftSync Faculty Portal</strong> to accept or decline this request. Your response will be emailed back to <strong>${escapeHtml(p.requesterName)}</strong>.</p>
`
    );
}

function substituteAcceptedTemplate(p: Record<string, string>): string {
    return baseTemplate(
        "Substitute Accepted",
        `
<h2>Substitute Accepted</h2>
<p>Hi <strong>${escapeHtml(p.recipientName)}</strong>,</p>
<p>Your substitute request has been <strong>accepted</strong> by <strong>${escapeHtml(p.substituteName)}</strong>.</p>
<div class="slot-card">
  <div class="row"><span class="label">Subject</span><span class="value">${escapeHtml(p.subject)}</span></div>
  <div class="row"><span class="label">Day</span><span class="value">${escapeHtml(p.day)}</span></div>
  <div class="row"><span class="label">Time Slot</span><span class="value">${escapeHtml(p.timeSlot)}</span></div>
  <div class="row"><span class="label">Room</span><span class="value">${escapeHtml(p.room)}</span></div>
  <div class="row"><span class="label">Substitute</span><span class="value">${escapeHtml(p.substituteName)}</span></div>
  <div class="row"><span class="label">Status</span><span class="badge badge-green">Accepted</span></div>
</div>
<p>The class is covered. The substitution is now reflected in the timetable.</p>
`
    );
}

function substituteDeclinedTemplate(p: Record<string, string>): string {
    return baseTemplate(
        "Substitute Declined",
        `
<h2>Substitute Declined</h2>
<p>Hi <strong>${escapeHtml(p.recipientName)}</strong>,</p>
<p>Unfortunately, <strong>${escapeHtml(p.substituteName)}</strong> has <strong>declined</strong> your substitute request.</p>
<div class="slot-card">
  <div class="row"><span class="label">Subject</span><span class="value">${escapeHtml(p.subject)}</span></div>
  <div class="row"><span class="label">Day</span><span class="value">${escapeHtml(p.day)}</span></div>
  <div class="row"><span class="label">Time Slot</span><span class="value">${escapeHtml(p.timeSlot)}</span></div>
  <div class="row"><span class="label">Status</span><span class="badge badge-red">Declined</span></div>
</div>
<p>Please open the <strong>ShiftSync Faculty Portal</strong> to find another substitute for this slot.</p>
`
    );
}

function timetableGeneratedTemplate(p: Record<string, string>): string {
    return baseTemplate(
        "New Timetable Published",
        `
<h2>New Timetable Published</h2>
<p>Hi <strong>${escapeHtml(p.recipientName)}</strong>,</p>
<p>A new timetable has been generated and published by the admin for <strong>${escapeHtml(p.institutionName || "your institution")}</strong>.</p>
<p>Log into the ShiftSync Faculty Portal to view your updated schedule.</p>
`
    );
}

function buildHtml(type: EmailType, p: Record<string, string>): string {
    switch (type) {
        case "substitute_request":
            return substituteRequestTemplate(p);
        case "substitute_accepted":
            return substituteAcceptedTemplate(p);
        case "substitute_declined":
            return substituteDeclinedTemplate(p);
        case "timetable_generated":
            return timetableGeneratedTemplate(p);
        default: {
            const _exhaustive: never = type;
            throw new Error(`Unsupported email type: ${String(_exhaustive)}`);
        }
    }
}

// ── Route Handler ──────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
    if (!verifySameOrigin(req)) {
        return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
    }

    try {
        const supabase = await createClient();
        const {
            data: { user },
            error: authErr,
        } = await supabase.auth.getUser();

        if (authErr || !user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const rate = checkRateLimit(`email:${user.id}`, 10, 60_000);
        if (!rate.ok) {
            return NextResponse.json(
                { error: "Too many email requests. Please try again later." },
                { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
            );
        }

        const { data: senderProfile, error: senderErr } = await supabase
            .from("profiles")
            .select("institution_id, role, full_name")
            .eq("id", user.id)
            .single();

        if (senderErr || !senderProfile?.institution_id) {
            return NextResponse.json({ error: "No institution configured" }, { status: 400 });
        }

        if (senderProfile.role !== "admin" && senderProfile.role !== "faculty") {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const rawBody = await req.json().catch(() => null);
        const parsed = EmailRequestSchema.safeParse(rawBody);
        if (!parsed.success) {
            return NextResponse.json(
                { error: "Invalid email request payload" },
                { status: 400 }
            );
        }

        const { recipientProfileId, subject, type, payload } = parsed.data;
        if (type === "timetable_generated" && senderProfile.role !== "admin") {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        // Resolve verified recipient email server-side and enforce same-institution scope
        const admin = createAdminClient();
        const { data: recipient, error: recipientErr } = await admin
            .from("profiles")
            .select("email, full_name, institution_id")
            .eq("id", recipientProfileId)
            .single();

        if (
            recipientErr ||
            !recipient ||
            recipient.institution_id !== senderProfile.institution_id ||
            !recipient.email
        ) {
            return NextResponse.json({ error: "Recipient not found" }, { status: 404 });
        }

        const html = buildHtml(type, {
            ...payload,
            recipientName: recipient.full_name || "Colleague",
        });

        const { user: smtpUser, transporter } = getTransporter();
        const info = await transporter.sendMail({
            from: `"ShiftSync" <${smtpUser}>`,
            to: recipient.email,
            subject,
            html,
        });

        return NextResponse.json({ success: true, messageId: info.messageId });
    } catch (err: unknown) {
        console.error("[email] Delivery error:", err);
        return NextResponse.json({ error: "Failed to send email." }, { status: 500 });
    }
}
