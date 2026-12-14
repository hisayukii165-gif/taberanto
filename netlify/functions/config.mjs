// 画面に「公開してよい」設定だけを渡す（Supabase の接続先と AdSense の ID）。
// 値は Netlify の環境変数に入れておく（コードには書かない）。
import { supabaseUrl as getUrl, supabaseKey as getKey, adsenseClient, adsenseSlot } from "../lib/env.mjs";

export default async () => {
  const supabaseUrl = getUrl();
  const supabaseKey = getKey();
  return Response.json(
    {
      supabaseUrl, supabaseKey, ready: Boolean(supabaseUrl && supabaseKey),
      adsenseClient: adsenseClient(), adsenseSlot: adsenseSlot(),
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
};

export const config = { path: "/api/config" };
