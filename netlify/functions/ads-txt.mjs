// /ads.txt を返す。AdSense の「サイト運営者 ID」を環境変数 ADSENSE_CLIENT に入れるだけで中身ができる。
import { adsenseClient } from "../lib/env.mjs";

export default async () => {
  const client = adsenseClient();
  const body = client
    ? `google.com, ${client.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`
    : "# AdSense の ID がまだ設定されていません\n";
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
};

export const config = { path: "/ads.txt" };
