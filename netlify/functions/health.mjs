// 設定の確認用。秘密の値そのものは返さず、「入っているか・形が正しそうか」だけを返す。
import { supabaseUrl, supabaseKey } from "../lib/env.mjs";

export default async () => {
  const raw = process.env.ANTHROPIC_API_KEY || "";
  const key = raw.trim();
  return Response.json({
    anthropicKey: {
      set: Boolean(key),
      startsWithSkAnt: key.startsWith("sk-ant-"),
      length: key.length,
      extraSpacesOrNewlines: raw !== key,
      oddCharacters: /[^A-Za-z0-9_-]/.test(key),
    },
    anthropicBaseUrlOverride: Boolean(process.env.ANTHROPIC_BASE_URL),
    supabase: { url: Boolean(supabaseUrl()), key: Boolean(supabaseKey()) },
  }, { headers: { "Cache-Control": "no-store" } });
};

export const config = { path: "/api/health" };
