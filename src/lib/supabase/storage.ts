import { createClient } from "@/lib/supabase/server";

/**
 * Create a short-lived signed URL for a private-bucket object path.
 * Returns null for missing paths or on error (so callers can render a fallback).
 */
export async function signedUrl(
  bucket: string,
  path: string | null | undefined,
  expiresInSeconds = 3600
): Promise<string | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresInSeconds);
  return error ? null : data.signedUrl;
}

/**
 * Batch version for list pages: sign many object paths with ONE storage API
 * call instead of a round trip per row. Returns path → URL; paths that are
 * missing or fail to sign are simply absent from the map.
 */
export async function signedUrls(
  bucket: string,
  paths: Array<string | null | undefined>,
  expiresInSeconds = 3600
): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(unique, expiresInSeconds);
  if (error || !data) return map;
  for (const u of data) {
    if (!u.error && u.path && u.signedUrl) map.set(u.path, u.signedUrl);
  }
  return map;
}
