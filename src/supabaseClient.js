import { createClient } from "@supabase/supabase-js";

// These two values come from .env.local on your computer and from Environment Variables on Vercel.
// They are safe to ship in the app: the database security rules decide who can see what.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error("Missing Supabase settings. Copy .env.example to .env.local and fill in the two values.");
}

export const supabase = createClient(url, key);
