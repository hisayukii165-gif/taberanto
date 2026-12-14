// 画面側に Supabase の「公開してよい」接続情報だけを渡す。
// 値は Netlify の環境変数に入れておく（コードには書かない）。
import { supabaseUrl as getUrl, supabaseKey as getKey } from "../lib/env.mjs";

export default async () => {
  const supabaseUrl = getUrl();
  const supabaseKey = getKey();
  return Response.json(
    { supabaseUrl, supabaseKey, ready: Boolean(supabaseUrl && supabaseKey) },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
};

export const config = { path: "/api/config" };
