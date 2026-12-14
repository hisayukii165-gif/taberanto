# たべらんと

料理の写真を撮るだけで、AI が料理名と推定カロリーを出してくれる食事日記アプリです。
日時・お店・場所・コメントも一緒に記録でき、キーワードや日付で見返せます。
スマホのホーム画面に追加すると、アプリのように使えます（PWA）。

公開アドレス：<https://taberanto.netlify.app>

## しくみ

| 役わり | 使うサービス | 料金 |
| --- | --- | --- |
| 画面の配信と AI の呼び出し | Netlify（静的サイト＋Functions） | 無料枠 |
| ログインと記録・写真の保存 | Supabase（Auth / Database / Storage） | 無料枠 |
| 写真からのカロリー推定 | Anthropic API（`claude-haiku-5-5`） | 従量課金（1回あたり約0.05円程度） |

- API キーなどの秘密の値は、すべて Netlify の「環境変数」に入れます。コードやチャットには書きません。
- 記録と写真は「本人だけが見られる」設定で保存されます（`supabase/setup.sql`）。
- AI 推定は使いすぎ防止のため、1人あたり24時間で50回までにしています（環境変数 `AI_DAILY_LIMIT` で変更可）。

## ファイル

```
public/                 画面（HTML・CSS・JavaScript・アイコン）
netlify/functions/      サーバー側の処理
  analyze.mjs           写真 → 料理名・カロリー（Anthropic API）
  config.mjs            画面に Supabase の接続先と AdSense の ID を渡す
  ads-txt.mjs           /ads.txt（AdSense の ID から自動で作る）
supabase/setup.sql      データベースの初期設定（SQL Editor で1回実行）
netlify.toml            Netlify の設定
```

## 公開までの手順（はじめての方向け）

### 1. Supabase（ログインと保存）

1. <https://supabase.com> で「Start your project」→ GitHub でサインイン。
2. 「New project」を押し、名前を `taberanto`、Region を `Northeast Asia (Tokyo)` にして作成。データベースのパスワードは自動生成のままで OK（メモ不要）。
3. 左メニューの「SQL Editor」を開き、このリポジトリの `supabase/setup.sql` の中身を全部貼り付けて「Run」。「Success」と出れば完了。
4. 画面上部の「Connect」または「Project Settings → API Keys」で次の2つを確認（あとで Netlify に貼ります。チャットには貼らないでください）。
   - Project URL（`https://xxxx.supabase.co`）
   - Publishable key（`sb_publishable_...`。古い画面では anon public key）

### 2. Anthropic API キー（AI 推定）

1. <https://console.anthropic.com> でアカウントを作成。
2. 「Billing」でクレジットを購入（最低額で十分です）。
3. 「Limits」で月の利用上限（例：$5）を設定しておくと安心です。
4. 「API Keys」→「Create Key」で名前 `taberanto` のキーを作り、表示された `sk-ant-...` をコピー（一度しか表示されません）。

### 3. Netlify（公開）

1. <https://app.netlify.com> に GitHub でサインイン。
2. 「Add new project」→「Import an existing project」→「GitHub」→ `taberanto` を選択。
3. 設定はそのまま（`netlify.toml` が読み込まれます）で「Deploy」。
4. 「Project configuration → Environment variables」で次の3つを追加し、「Deploys → Trigger deploy」で再デプロイ。

   | Key | Value |
   | --- | --- |
   | `SUPABASE_URL`（`NEXT_PUBLIC_SUPABASE_URL` でも可） | Supabase の Project URL |
   | `SUPABASE_PUBLISHABLE_KEY`（`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` でも可） | Supabase の Publishable key |
   | `ANTHROPIC_API_KEY` | Anthropic の API キー（Secret にチェック） |

5. 「Project configuration → Change project name」で `taberanto` など好きな名前にすると、URL が `https://taberanto.netlify.app` のようになります。

### 4. Supabase にアプリの URL を教える

Supabase の「Authentication → URL Configuration」で「Site URL」に Netlify の URL（例 `https://taberanto.netlify.app`）を入れて保存。
これで登録確認メールやパスワード再設定メールのリンクがアプリに戻ってきます。

### 5. スマホで使う

- iPhone：Safari で URL を開き、共有ボタン →「ホーム画面に追加」。
- Android：Chrome で開き、メニュー →「ホーム画面に追加」。

## 広告（Google AdSense）

広告のしくみは組み込み済みです。たべらんとのサイト運営者 ID（`ca-pub-1026913505070479`）は各ページの `<head>` と `/ads.txt` に入っています。別の ID に変えるときや広告枠を出すときは、Netlify の環境変数を使います。

| Key | Value | いつ入れる |
| --- | --- | --- |
| `ADSENSE_CLIENT` | AdSense の「サイト運営者 ID」（`pub-` で始まる番号。`ca-pub-…` でも可） | 任意。別の ID にするときだけ（各 HTML の `<head>` の ID も変える） |
| `ADSENSE_SLOT` | 広告ユニットの ID（数字だけ） | 任意。入れなければ「自動広告」だけを使う |

- `/ads.txt` は ID から自動で作られます。
- `ADSENSE_SLOT` を入れると、トップページの紹介の下と、記録一覧の下に広告枠が出ます。
- 審査に向けて、ログイン前に読める紹介文・`guide.html`（使い方とカロリーの目安）・`about.html`（運営者情報とお問い合わせ）・広告について書いた `privacy.html` を用意しています。
- お問い合わせフォームは Netlify Forms を使います。Netlify の「Forms」で「Enable form detection」を一度押し、次のデプロイから受け付けが始まります。

## 今後の予定

- ストア公開：Capacitor でアプリ化して App Store / Google Play へ。

## うまく動かないとき

- <https://taberanto.netlify.app/api/health> を開くと、AI のキーや Supabase の設定が入っているかを確認できます（キーの値そのものは表示されません）。
- Netlify の環境変数を変えたあとは、作り直し（再デプロイ）をしないと反映されません。
- 環境変数に「Different values」と出ている場合は、Production（本番）の値が正しいかを確認してください。
