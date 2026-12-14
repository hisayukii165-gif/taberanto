// Google AdSense の広告枠。広告ユニット ID（ADSENSE_SLOT）があるときだけ決めた場所に広告を出す。
let started = false;
let ready = null; // 広告の設定（ID が正しいときだけ入る）

export async function initAds(cfg) {
  if (started) return;
  started = true;
  if (!cfg) {
    try { cfg = await (await fetch("/api/config")).json(); } catch (_) { return; }
  }
  const client = cfg && cfg.adsenseClient;
  if (!client || !/^ca-pub-\d+$/.test(client)) return;

  // ページの <head> にすでに AdSense のコードがあれば、もう一度は読み込まない
  if (!document.querySelector('script[src*="adsbygoogle.js"]')) {
    const s = document.createElement("script");
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${client}`;
    document.head.appendChild(s);
  }

  ready = cfg;
  fillAdSlots();
}

// 画面に見えている空の広告枠（.ad-slot）に広告を入れる。ログイン後など、表示が切り替わったあとにも呼ぶ。
// 広告ユニット ID がなければ何もしない（AdSense の「自動広告」に任せる）。
export function fillAdSlots() {
  const slot = ready && ready.adsenseSlot;
  if (!slot || !/^\d+$/.test(slot)) return;
  document.querySelectorAll(".ad-slot:not([data-filled])").forEach((box) => {
    if (box.parentElement.closest("[hidden]")) return; // 隠れている画面の枠は、表示されたときに入れる
    box.dataset.filled = "1";
    const ins = document.createElement("ins");
    ins.className = "adsbygoogle";
    ins.style.display = "block";
    ins.dataset.adClient = ready.adsenseClient;
    ins.dataset.adSlot = slot;
    ins.dataset.adFormat = "auto";
    ins.dataset.fullWidthResponsive = "true";
    box.appendChild(ins);
    box.hidden = false;
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  });
}
