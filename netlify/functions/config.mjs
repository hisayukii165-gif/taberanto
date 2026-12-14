// 画面側に Supabase の「公開してよい」接続情報だけを渡す。
// 値は Netlify の環境変数に入れておく（コードには書かない）。
export default async () => {
  const supabaseUrl = process.env.SUPABASE_URL || "";
  const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  return Response.json(
    { supabaseUrl, supabaseKey, ready: Boolean(supabaseUrl && supabaseKey) },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
};

export const config = { path: "/api/config" };
