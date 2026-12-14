// Supabase の接続先。Supabase の「Connect」画面の .env.local をそのまま貼った名前（NEXT_PUBLIC_…）でも読めるようにする。
const pick = (...names) => names.map((n) => process.env[n]).find(Boolean) || "";

export const supabaseUrl = () => pick("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
export const supabaseKey = () => pick(
  "SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY",
);
