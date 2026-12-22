import { createClient } from "@supabase/supabase-js";

if (typeof window !== "undefined") {
    throw new Error("createAdminClient() must only be called on the server.");
}

// Service-role client — server-side only, never expose to browser
export function createAdminClient() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url || !serviceKey) {
        throw new Error("Server database configuration is incomplete.");
    }

    return createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
    });
}
