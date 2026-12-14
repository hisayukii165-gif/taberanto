// Supabase の接続先。Supabase の「Connect」画面の .env.local をそのまま貼った名前（NEXT_PUBLIC_…）でも読めるようにする。
const pick = (...names) => names.map((n) => process.env[n]).find(Boolean) || "";

export const supabaseUrl = () => pick("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
export const supabaseKey = () => pick(
  "SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY",
);

// Google AdSense。Netlify の環境変数 ADSENSE_CLIENT に「pub-1234…」か「ca-pub-1234…」を入れると広告が有効になる。
// 形が正しくない値は無視する（画面にそのまま埋め込むため）。
export const adsenseClient = () => {
  const m = pick("ADSENSE_CLIENT", "ADSENSE_PUBLISHER_ID").trim().match(/^(?:ca-)?pub-(\d{10,20})$/);
  return m ? `ca-pub-${m[1]}` : "";
};
// 広告ユニットの ID（数字だけ）。空なら「自動広告」だけを使う。
export const adsenseSlot = () => {
  const v = pick("ADSENSE_SLOT").trim();
  return /^\d{5,20}$/.test(v) ? v : "";
};
