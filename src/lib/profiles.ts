import { cache } from "react";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

/**
 * Load a profile for the public pages. RLS returns a private profile only to
 * its owner, so everyone else gets a 404. The owner gets `isOwner` so the page
 * can say it isn't visible yet.
 */
export const loadPublicProfile = cache(async (username: string) => {
  const { supabase, user } = await getUser();
  const name = decodeURIComponent(username).toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(name)) notFound();
  const { data } = await supabase.from("profiles").select("*").eq("username", name).maybeSingle();
  if (!data) notFound();
  const profile = data as Profile;
  return { supabase, profile, isOwner: user?.id === profile.id };
});
