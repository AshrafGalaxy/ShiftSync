import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { verifySameOrigin } from "@/lib/security";

const InviteIdSchema = z.string().uuid("Invalid invite identifier.");

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const { id: rawId } = await context.params;
  const parsedId = InviteIdSchema.safeParse(rawId);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid invite identifier." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, institution_id")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || profile.role !== "admin" || !profile.institution_id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const revokedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("institution_invites")
    .update({ revoked_at: revokedAt })
    .eq("id", parsedId.data)
    .eq("institution_id", profile.institution_id)
    .is("revoked_at", null)
    .select("id, revoked_at")
    .maybeSingle();

  if (error) {
    console.error("[api/invites/[id]] DELETE error:", error.message);
    return NextResponse.json({ error: "Failed to revoke invite link." }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json(
      { error: "Invite link not found or already revoked." },
      { status: 404 }
    );
  }

  return NextResponse.json({ success: true, id: data.id, revoked_at: data.revoked_at });
}
