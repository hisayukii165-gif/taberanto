import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";
import { initAds, fillAdSlots } from "/ads.js";

const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const localStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const jpDate = (s) => { if (!s) return ""; const [d, t] = s.split("T"); const [y, m, dd] = d.split("-"); return `${y}年${+m}月${+dd}日 ${t || ""}`.trim(); };
const todayKey = () => localStr(new Date()).slice(0, 10);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

let sb = null;      // Supabase クライアント
let user = null;
let items = [];     // 自分の記録
let urls = {};      // photo_path -> 表示用URL
let cur = null;     // 入力中の追加情報（位置・AI内訳）
let editing = null; // 編集中の記録
let blob = null;    // 縮小した写真
let busy = false;
let signUpMode = false;

if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

/* ---------- 画像 ---------- */
function shrink(file, max) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      let w = im.naturalWidth, h = im.naturalHeight;
      const r = Math.min(1, max / Math.max(w, h));
      w = Math.round(w * r); h = Math.round(h * r);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d").drawImage(im, 0, 0, w, h);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? res(b) : rej(new Error("画像の変換に失敗しました"))), "image/jpeg", 0.82);
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error("この画像は読み込めません")); };
    im.src = url;
  });
}
const toDataURL = (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });

/* ---------- 画面の切り替え ---------- */
function show(view) {
  $("boot").hidden = true;
  $("login").hidden = view !== "login";
  $("resetForm").hidden = view !== "reset";
  $("app").hidden = view !== "app";
  $("intro").hidden = view === "app";
  $("todayBox").hidden = view !== "app";
  $("logout").hidden = view !== "app";
}

/* ---------- ログイン ---------- */
function setMode(up) {
  signUpMode = up;
  $("tabIn").setAttribute("aria-selected", String(!up));
  $("tabUp").setAttribute("aria-selected", String(up));
  $("authBtn").textContent = up ? "登録する" : "ログイン";
  $("pw").autocomplete = up ? "new-password" : "current-password";
  $("authMsg").textContent = "";
}
$("tabIn").onclick = () => setMode(false);
$("tabUp").onclick = () => setMode(true);

const authErr = (e) => {
  const m = (e && e.message) || String(e);
  if (/Invalid login credentials/i.test(m)) return "メールアドレスかパスワードが違います。";
  if (/Email not confirmed/i.test(m)) return "メールの確認がまだです。届いたメールのリンクを押してください。";
  if (/already registered/i.test(m)) return "このメールアドレスは登録済みです。「ログイン」からどうぞ。";
  if (/rate limit/i.test(m)) return "短時間に何度も試したため、少し待ってからお試しください。";
  return "うまくいきませんでした：" + m;
};

$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("email").value.trim(), password = $("pw").value;
  $("authBtn").disabled = true;
  $("authMsg").textContent = "";
  try {
    if (signUpMode) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
      if (error) throw error;
      $("authMsg").textContent = data.session ? "登録できました。" : "確認メールを送りました。メールのリンクを押してから、ここでログインしてください。";
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) { $("authMsg").textContent = authErr(err); }
  finally { $("authBtn").disabled = false; }
});

$("forgot").onclick = async () => {
  const email = $("email").value.trim();
  if (!email) { $("authMsg").textContent = "先にメールアドレスを入れてから押してください。"; return; }
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
  $("authMsg").textContent = error ? authErr(error) : "パスワード再設定のメールを送りました。";
};

$("resetForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await sb.auth.updateUser({ password: $("pw2").value });
  if (error) { $("resetMsg").textContent = authErr(error); return; }
  $("resetMsg").textContent = "";
  history.replaceState(null, "", "/");
  startApp();
});

$("logout").onclick = async () => { await sb.auth.signOut(); };

/* ---------- データ ---------- */
async function loadItems() {
  const { data, error } = await sb.from("meals").select("*").order("eaten_at", { ascending: false });
  if (error) { $("saveMsg").textContent = "記録を読み込めませんでした：" + error.message; return; }
  items = data || [];
  const paths = items.map((x) => x.photo_path).filter((p) => p && !urls[p]);
  if (paths.length) {
    const { data: signed } = await sb.storage.from("photos").createSignedUrls(paths, 60 * 60 * 24);
    (signed || []).forEach((s) => { if (s.signedUrl) urls[s.path] = s.signedUrl; });
  }
  render();
}

/* ---------- 一覧 ---------- */
function render() {
  const tk = todayKey();
  const q = $("q").value.trim().toLowerCase(), dy = $("day").value;
  $("todayK").textContent = items.filter((x) => (x.eaten_at || "").startsWith(tk)).reduce((s, x) => s + (+x.kcal || 0), 0).toLocaleString();
  const list = items.filter((x) => (!dy || (x.eaten_at || "").startsWith(dy)) && (!q || [x.dish, x.shop, x.place, x.comment].join(" ").toLowerCase().includes(q)));
  $("count").textContent = q || dy ? `${list.length}件見つかりました（全${items.length}件）` : `記録 全${items.length}件`;
  if (!items.length) { $("list").innerHTML = '<p class="empty">まだ記録がありません。<br>上のボタンから料理の写真を撮ってみましょう。</p>'; return; }
  if (!list.length) { $("list").innerHTML = '<p class="empty">条件に合う記録はありません。</p>'; return; }
  const groups = {};
  list.forEach((x) => { const k = (x.eaten_at || "日付なし").slice(0, 10); (groups[k] = groups[k] || []).push(x); });
  $("list").innerHTML = Object.entries(groups).map(([day, arr]) => {
    const tot = arr.reduce((s, x) => s + (+x.kcal || 0), 0);
    const dl = day.includes("-") ? jpDate(day) : day;
    return `<h2>${esc(dl)}<span>合計 ${tot.toLocaleString()} kcal</span></h2>` + arr.map((x) => {
      const src = x.photo_path ? urls[x.photo_path] : "";
      const map = x.lat != null && x.lng != null ? ` <a href="https://www.google.com/maps?q=${+x.lat},${+x.lng}" target="_blank" rel="noopener">地図</a>` : "";
      return `<article class="card" data-id="${esc(x.id)}">
        ${src ? `<img src="${esc(src)}" alt="${esc(x.dish || "料理")}の写真" loading="lazy">` : ""}
        <div class="cap">
          <div class="k">推定 約${(+x.kcal || 0).toLocaleString()}kcal</div>
          <div class="d">${esc(x.dish || "料理名なし")}</div>
          <div class="m">${esc(jpDate(x.eaten_at))}</div>
          <div class="m">${esc([x.shop, x.place].filter(Boolean).join("／"))}${map}</div>
          ${x.comment ? `<div class="c">${esc(x.comment)}</div>` : ""}
          <div class="btns"><button type="button" class="ghost" data-act="edit">編集</button><button type="button" class="ghost" data-act="del">削除</button></div>
          <div class="ask" hidden>この記録を削除しますか？ <div class="btns"><button type="button" class="pri" style="width:auto;margin:0" data-act="yes">削除する</button><button type="button" class="ghost" data-act="no">やめる</button></div></div>
        </div></article>`;
    }).join("");
  }).join("");
}

$("list").addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const card = b.closest(".card"); const id = card.dataset.id; const ask = card.querySelector(".ask");
  const it = items.find((x) => x.id === id);
  const act = b.dataset.act;
  if (act === "del") ask.hidden = false;
  else if (act === "no") ask.hidden = true;
  else if (act === "edit") openEdit(it);
  else if (act === "yes") {
    b.disabled = true;
    const { error } = await sb.from("meals").delete().eq("id", id);
    if (error) { $("saveMsg").textContent = "削除できませんでした：" + error.message; b.disabled = false; return; }
    if (it && it.photo_path) await sb.storage.from("photos").remove([it.photo_path]).catch(() => {});
    items = items.filter((x) => x.id !== id);
    render();
  }
});

$("q").addEventListener("input", render);
$("day").addEventListener("change", render);
$("clearF").onclick = () => { $("q").value = ""; $("day").value = ""; render(); };

/* ---------- 入力フォーム ---------- */
function resetForm() {
  ["dish", "kcal", "shop", "place", "comment"].forEach((k) => ($(k).value = ""));
  $("aiBox").hidden = true; $("aiStatus").textContent = ""; $("gpsNote").textContent = ""; $("retry").hidden = true;
  cur = null; editing = null; blob = null; $("file").value = "";
}
function openForm(label) {
  $("save").textContent = label; $("form").hidden = false; $("shootBtn").hidden = true;
  $("form").scrollIntoView({ behavior: "smooth" });
}
function closeForm() { resetForm(); $("form").hidden = true; $("shootBtn").hidden = false; }
$("cancel").onclick = closeForm;

function openEdit(it) {
  resetForm(); editing = it; cur = { lat: it.lat, lng: it.lng, breakdown: it.breakdown, memo: it.memo };
  const src = it.photo_path ? urls[it.photo_path] : "";
  $("prev").src = src || ""; $("prev").hidden = !src;
  $("dish").value = it.dish || ""; $("kcal").value = it.kcal || ""; $("when").value = it.eaten_at || "";
  $("shop").value = it.shop || ""; $("place").value = it.place || ""; $("comment").value = it.comment || "";
  if (it.breakdown && it.breakdown.length) showAI(it);
  openForm("変更を保存");
}

function showAI(r) {
  const box = $("aiBox"); box.hidden = false; box.innerHTML = "";
  const t = document.createElement("div"); t.textContent = "AIの内訳"; t.style.fontWeight = "800"; box.append(t);
  if (r.breakdown && r.breakdown.length) {
    const ul = document.createElement("ul");
    r.breakdown.forEach((b) => { const li = document.createElement("li"); li.textContent = `${b.item}：約${b.kcal}kcal`; ul.append(li); });
    box.append(ul);
  }
  if (r.memo) { const p = document.createElement("div"); p.style.marginTop = "6px"; p.textContent = r.memo; box.append(p); }
}

async function analyze() {
  if (!blob) return;
  busy = true; $("retry").hidden = true;
  $("aiStatus").innerHTML = '<span class="spin"></span>AIが料理とカロリーを推定中…';
  try {
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token || ""}` },
      body: JSON.stringify({ image: await toDataURL(blob), lat: cur?.lat, lng: cur?.lng }),
    });
    const text = await res.text();
    let r = {};
    try { r = JSON.parse(text); } catch (_) {}
    if (!res.ok) throw new Error(r.error || `エラー（${res.status}）${text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 80)}`);
    $("aiStatus").textContent = "AIの推定を入れました。必要なら直してください。";
    if (r.dish && !$("dish").value) $("dish").value = r.dish;
    if (r.kcal != null) $("kcal").value = r.kcal;
    if (r.place && !$("place").value) { $("place").value = r.place; $("gpsNote").textContent = "写真の位置情報から推定した住所です（違っていたら直してください）。"; }
    cur.breakdown = r.breakdown || []; cur.memo = r.memo || "";
    showAI(cur);
  } catch (err) {
    $("aiStatus").textContent = "AI推定ができませんでした：" + (err.message || err) + "（手入力もできます）";
  } finally { busy = false; $("retry").hidden = false; }
}
$("retry").onclick = analyze;

$("here").onclick = () => {
  if (!navigator.geolocation) { $("gpsNote").textContent = "この端末では現在地が使えません。"; return; }
  $("gpsNote").textContent = "現在地を調べています…";
  navigator.geolocation.getCurrentPosition(
    (p) => { cur = cur || {}; cur.lat = p.coords.latitude; cur.lng = p.coords.longitude; $("gpsNote").textContent = "現在地を記録しました（一覧の「地図」から開けます）。住所は手入力してください。"; },
    () => { $("gpsNote").textContent = "現在地を取得できませんでした（位置情報の許可を確認してください）。"; },
    { enableHighAccuracy: true, timeout: 15000 },
  );
};

$("file").addEventListener("change", async () => {
  const f = $("file").files[0]; if (!f) return;
  resetForm(); cur = {};
  openForm("記録する");
  $("prev").hidden = false; $("prev").src = URL.createObjectURL(f);
  let when = null;
  try {
    if (window.exifr) {
      const ex = await exifr.parse(f, { pick: ["DateTimeOriginal", "CreateDate"] }).catch(() => null);
      when = ex && (ex.DateTimeOriginal || ex.CreateDate);
      const g = await exifr.gps(f).catch(() => null);
      if (g && isFinite(g.latitude) && isFinite(g.longitude)) { cur.lat = g.latitude; cur.lng = g.longitude; }
    }
  } catch (_) {}
  const okDate = when instanceof Date && !isNaN(when);
  $("when").value = localStr(okDate ? when : new Date());
  $("gpsNote").textContent = (cur.lat != null ? "写真に位置情報がありました。" : "写真に位置情報がないため、場所は手入力してください。") + (okDate ? "" : " 日時は今の時刻を入れています。");
  try { blob = await shrink(f, 1280); } catch (err) { $("aiStatus").textContent = err.message; return; }
  analyze();
});

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) { $("aiStatus").textContent = "AIの推定が終わるまでお待ちください。"; return; }
  const btn = $("save"); btn.disabled = true; const old = btn.textContent; btn.textContent = "保存中…";
  try {
    const row = {
      dish: $("dish").value.trim(), kcal: Math.round(+$("kcal").value || 0), eaten_at: $("when").value || null,
      shop: $("shop").value.trim(), place: $("place").value.trim(), comment: $("comment").value.trim(),
    };
    if (cur) {
      if (cur.lat != null) { row.lat = cur.lat; row.lng = cur.lng; }
      if (cur.breakdown) { row.breakdown = cur.breakdown; row.memo = cur.memo || ""; }
    }
    if (blob) {
      const path = `${user.id}/${crypto.randomUUID()}.jpg`;
      const small = await shrink(blob, 1080);
      const { error } = await sb.storage.from("photos").upload(path, small, { contentType: "image/jpeg" });
      if (error) throw new Error("写真を保存できませんでした：" + error.message);
      row.photo_path = path;
    }
    const q = editing ? sb.from("meals").update(row).eq("id", editing.id) : sb.from("meals").insert(row);
    const { error } = await q;
    if (error) throw error;
    if (editing && blob && editing.photo_path) await sb.storage.from("photos").remove([editing.photo_path]).catch(() => {});
    $("saveMsg").textContent = "記録しました。"; setTimeout(() => ($("saveMsg").textContent = ""), 3000);
    closeForm();
    await loadItems();
    $("list").scrollIntoView({ behavior: "smooth" });
  } catch (err) { $("saveMsg").textContent = "保存できませんでした：" + (err.message || err); }
  finally { btn.disabled = false; btn.textContent = old; }
});

/* ---------- 起動 ---------- */
function startApp() { show("app"); fillAdSlots(); loadItems(); }

(async () => {
  let cfg;
  try { cfg = await (await fetch("/api/config")).json(); } catch (_) { cfg = {}; }
  await initAds(cfg);
  if (!cfg.ready) { $("boot").textContent = "準備中です（サーバーの設定がまだ終わっていません）。"; return; }
  sb = createClient(cfg.supabaseUrl, cfg.supabaseKey);
  let recovering = /type=recovery/.test(location.hash);
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") { recovering = true; user = session?.user || null; show("reset"); return; }
    const was = user?.id;
    user = session?.user || null;
    if (recovering) return;
    if (!user) { items = []; urls = {}; show("login"); }
    else if (was !== user.id) startApp();
  });
  const { data: { session } } = await sb.auth.getSession();
  if (!session && !recovering) show("login");
})();
