// 料理写真から料理名・推定カロリー・内訳を出す。
// Anthropic の API キーはサーバー側（Netlify の環境変数）にだけ置き、ブラウザには渡さない。
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

const MODEL = process.env.AI_MODEL || "claude-haiku-5-5";
const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 50); // 1人あたり1日の上限回数
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const Meal = z.object({
  dish: z.string(),
  kcal: z.number(),
  breakdown: z.array(z.object({ item: z.string(), kcal: z.number() })),
  memo: z.string(),
  place: z.string(),
});

const client = new Anthropic(); // ANTHROPIC_API_KEY を環境変数から読む

const json = (body, status = 200) => Response.json(body, { status });

async function getUser(token) {
  const res = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: supabaseKey() },
  });
  if (!res.ok) return null;
  return res.json();
}

function supabaseKey() {
  return process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "";
}

// 使いすぎ防止：ai_usage テーブルに1回ずつ記録し、今日の回数を数える（本人の権限で実行）
async function checkAndCountUsage(token, userId) {
  const base = `${process.env.SUPABASE_URL}/rest/v1/ai_usage`;
  const headers = { Authorization: `Bearer ${token}`, apikey: supabaseKey(), "Content-Type": "application/json" };
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const countRes = await fetch(`${base}?select=id&user_id=eq.${userId}&created_at=gte.${encodeURIComponent(since)}`, {
    headers: { ...headers, Prefer: "count=exact", Range: "0-0" },
  });
  if (!countRes.ok) throw new Error("usage table not ready");
  const total = Number((countRes.headers.get("content-range") || "").split("/")[1] || 0);
  if (total >= DAILY_LIMIT) return false;
  await fetch(base, { method: "POST", headers, body: JSON.stringify({ user_id: userId }) });
  return true;
}

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "AIの設定がまだです（APIキー未設定）" }, 503);

  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const user = token ? await getUser(token) : null;
  if (!user?.id) return json({ error: "ログインしてください" }, 401);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const image = String(body.image || "");
  const m = image.match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
  if (!m) return json({ error: "画像の形式が読み取れません" }, 400);
  if (m[2].length * 0.75 > MAX_IMAGE_BYTES) return json({ error: "画像が大きすぎます" }, 413);

  try {
    if (!(await checkAndCountUsage(token, user.id))) {
      return json({ error: `AI推定は1日${DAILY_LIMIT}回までです。明日また使えます。` }, 429);
    }
  } catch {
    return json({ error: "データベースの準備ができていません（setup.sql を実行してください）" }, 503);
  }

  const lat = Number(body.lat), lng = Number(body.lng);
  const gps = Number.isFinite(lat) && Number.isFinite(lng)
    ? `\n撮影地の緯度経度は ${lat.toFixed(5)}, ${lng.toFixed(5)} です。この座標のおおよその住所を「都道府県＋市区町村（＋町名）」で推定し place に入れてください。自信がなければ空文字。`
    : "\n位置情報はないので place は空文字にしてください。";

  try {
    const res = await client.messages.parse({
      model: MODEL,
      max_tokens: 2000,
      output_config: { effort: "low", format: zodOutputFormat(Meal) },
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } },
          {
            type: "text",
            text: `この料理写真を見て、料理名と推定カロリー(kcal)を日本語で答えてください。写真から見える量（分からなければ一般的な1人前）を基準にし、主な構成ごとの内訳（例「ご飯 約200g」）も出してください。memo には推定の根拠や注意を一言。料理が写っていなければ dish を「料理が見つかりません」、kcal を 0 にしてください。${gps}`,
          },
        ],
      }],
    });
    if (res.stop_reason === "refusal" || !res.parsed_output) return json({ error: "この写真は推定できませんでした" }, 422);
    const r = res.parsed_output;
    return json({
      dish: r.dish,
      kcal: Math.max(0, Math.round(r.kcal)),
      breakdown: r.breakdown.map((b) => ({ item: b.item, kcal: Math.max(0, Math.round(b.kcal)) })),
      memo: r.memo,
      place: r.place,
    });
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ error: "AIが混み合っています。少し待ってからお試しください。" }, 429);
    if (err instanceof Anthropic.AuthenticationError) return json({ error: "AIのAPIキーが正しくありません（管理者向け）" }, 503);
    if (err instanceof Anthropic.APIError) {
      console.error("Anthropic API error", err.status, err.message);
      return json({ error: "AI推定に失敗しました。もう一度お試しください。" }, 502);
    }
    console.error(err);
    return json({ error: "AI推定に失敗しました。" }, 500);
  }
};

export const config = { path: "/api/analyze" };
