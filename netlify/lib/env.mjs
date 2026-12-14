// Supabase の接続先。Supabase の「Connect」画面の .env.local をそのまま貼った名前（NEXT_PUBLIC_…）でも読めるようにする。
const pick = (...names) => names.map((n) => process.env[n]).find(Boolean) || "";

export const supabaseUrl = () => pick("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
export const supabaseKey = () => pick(
  "SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY",
);

// Google AdSense のサイト運営者 ID。公開してよい値なので、たべらんとの ID をそのまま書いておく。
// 別の ID を使うときは Netlify の環境変数 ADSENSE_CLIENT に「pub-…」か「ca-pub-…」を入れる。
// 形が正しくない値は無視する（画面にそのまま埋め込むため）。
export const DEFAULT_ADSENSE_CLIENT = "ca-pub-1026913505070479";
export const adsenseClient = () => {
  const v = pick("ADSENSE_CLIENT", "ADSENSE_PUBLISHER_ID").trim() || DEFAULT_ADSENSE_CLIENT;
  const m = v.match(/^(?:ca-)?pub-(\d{10,20})$/);
  return m ? `ca-pub-${m[1]}` : "";
};
// 広告ユニットの ID（数字だけ）。空なら「自動広告」だけを使う。
export const adsenseSlot = () => {
  const v = pick("ADSENSE_SLOT").trim();
  return /^\d{5,20}$/.test(v) ? v : "";
};
