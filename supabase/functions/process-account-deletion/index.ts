// VUDesk immediate self-service account deletion.
// Invoke from an authenticated VUDesk session. The caller identity is derived
// from the verified Supabase access token; no user ID or shared secret is accepted.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://vudesk.pages.dev",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);

function corsHeaders(req: Request) {
  const origin = req.headers.get("Origin") ?? "";
  let allowedOrigin = allowedOrigins.has(origin) ? origin : "https://vudesk.pages.dev";

  // Cloudflare Pages preview deployments use one subdomain under
  // vudesk.pages.dev (for example, <commit>.vudesk.pages.dev). Allow those
  // previews so the isolated staging app can exercise account deletion.
  // Do not allow arbitrary origins or nested subdomains.
  if (!allowedOrigins.has(origin)) {
    try {
      const parsed = new URL(origin);
      if (
        parsed.protocol === "https:" &&
        /^[a-z0-9-]+\\.vudesk\\.pages\\.dev$/i.test(parsed.hostname)
      ) {
        allowedOrigin = origin;
      }
    } catch {
      // Keep the production fallback for malformed or untrusted origins.
    }
  }

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

async function removeUserStorage(
  admin: ReturnType<typeof createClient>,
  bucket: string,
  userId: string,
) {
  const storage = admin.storage.from(bucket);
  const paths: string[] = [];

  async function walk(prefix: string, depth: number): Promise<void> {
    if (depth > 4) throw new Error("Storage folder nesting exceeded safety limit.");
    let offset = 0;
    const pageSize = 500;
    while (true) {
      const { data, error } = await storage.list(prefix, {
        limit: pageSize,
        offset,
        sortBy: { column: "name", order: "asc" },
      });
      if (error) throw new Error(`Storage listing failed for ${bucket}: ${error.message}`);
      const entries = data ?? [];
      for (const entry of entries) {
        const path = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.id === null) await walk(path, depth + 1);
        else paths.push(path);
      }
      if (entries.length < pageSize) break;
      offset += entries.length;
    }
  }

  await walk(userId, 0);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await storage.remove(paths.slice(i, i + 100));
    if (error) throw new Error(`Storage removal failed for ${bucket}: ${error.message}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed." }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return json(req, { error: "You must be signed in to delete your account." }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json(req, { error: "Deletion service configuration is incomplete." }, 500);

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // getUser(token) validates the JWT with Supabase Auth. Never accept an
  // account ID supplied by the browser.
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  const user = authData.user;
  if (authError || !user?.id || !user.email) {
    return json(req, { error: "Your session could not be verified. Sign in again and retry." }, 401);
  }

  // Enforce recent authentication server-side. Frontend reauthentication alone
  // is not a security boundary because callers can invoke this endpoint directly.
  const { data: claimsData, error: claimsError } = await admin.auth.getClaims(token);
  const authTime = Number(claimsData?.claims?.auth_time);
  const ageSeconds = Math.floor(Date.now() / 1000) - authTime;
  if (claimsError || !Number.isFinite(authTime) || ageSeconds < 0 || ageSeconds > 300) {
    return json(req, { error: "For security, verify your password again before deleting your account." }, 403);
  }

  const userId = user.id;

  try {
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id,account_deleted_at")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      console.error("Account deletion profile lookup failed.", profileError);
      return json(req, { error: "We could not access your profile to complete deletion. Please retry." }, 500);
    }
    if (!profile) return json(req, { error: "Your profile could not be found. Please contact support." }, 404);

    // Delete only this user's personal media. Shared conversation attachments
    // and moderation evidence are intentionally retained.
    for (const bucket of ["profile-media", "portfolio-media", "application-media"]) {
      await removeUserStorage(admin, bucket, userId);
    }

    const { error: jobsError } = await admin.from("jobs")
      .update({ status: "closed" }).eq("poster_id", userId).neq("status", "closed");
    if (jobsError) throw new Error("Could not close your public job posts. Please retry.");

    const { error: listingsError } = await admin.from("commission_listings")
      .update({ status: "archived" }).eq("creator_id", userId).neq("status", "archived");
    if (listingsError) throw new Error("Could not archive your commission listings. Please retry.");

    const anonymizedUsername = `deleted-${userId.replaceAll("-", "").slice(0, 16)}`;
    const { error: anonymizeError } = await admin.from("profiles").update({
      display_name: "Deleted user",
      imvu_username: anonymizedUsername,
      avatar_url: null,
      banner_url: null,
      bio: null,
      specialties: [],
      services: [],
      profile_visibility: "hidden",
      availability: "unavailable",
      account_deleted_at: profile.account_deleted_at ?? new Date().toISOString(),
    }).eq("id", userId);
    if (anonymizeError) throw new Error("Could not anonymize your profile. Please retry.");

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) {
      console.error("Supabase Auth account deletion failed.", deleteError);
      return json(req, { error: "Your profile was anonymized, but sign-in account deletion failed. Please contact support before retrying." }, 500);
    }

    return json(req, { status: "completed" });
  } catch (error) {
    console.error("Account deletion failed.", error);
    return json(req, {
      error: error instanceof Error ? error.message : "Account deletion failed. Please retry.",
    }, 500);
  }
});
