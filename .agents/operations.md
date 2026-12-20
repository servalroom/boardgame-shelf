# 運用

## 環境変数とバインディング

Git 管理する `cloudflare.config.ts` には D1・R2 のバインディング、Discord の Client ID と公開鍵を記載する。実際のシークレット値は記載しない。

| 設定 | 保存先 | 用途 |
| --- | --- | --- |
| `CF_ACCOUNT_ID`、`CLOUDFLARE_API_TOKEN` | GitHub Actions Secrets | Cloudflare CLI の CI 認証と対象アカウントの指定 |
| `DISCORD_ALLOWED_GUILD_ID` | Workers Secrets | ログインとコマンドを許可するサーバー |
| `DISCORD_ADMIN_IDS` | Workers Secrets | 初回ログイン時の管理者判定。複数の場合はカンマ区切り |
| `DISCORD_CLIENT_SECRET` | Workers Secrets | Discord OAuth2 |

ローカルでは Discord 用の3項目を Git 管理外の `.dev.vars` に設定する。テストだけなら設定不要。コマンド登録スクリプト用の `DISCORD_GUILD_ID` には、Worker の `DISCORD_ALLOWED_GUILD_ID` と同じ値を指定する。

## 開発と配信

`mise run dev` でローカルD1を更新し、`cf dev` でViteを起動する。D1とR2の既存データを引き継ぐため、`scripts/migrate-d1.mjs` の `--persist-to` と `vite.config.ts` の `persistState.path` は両方とも `.wrangler/state` を指定する。

`cloudflare.config.ts` の `worker.assets.notFoundHandling` は `single-page-application`。APIや認証のリクエストがSPAのHTMLにフォールバックするのを防ぐため、`runWorkerFirst` に `/api/*`、`/auth/*`、`/img/*`、`/discord/*` を指定する。

## デプロイ

GitHub Actionsは`ci.yml`と`deploy.yml`の2ワークフローに分かれる。

- `ci.yml`：push・PR時に`check` → `typecheck` → `test` → `build`を実行する
- `deploy.yml`：`ci.yml`がmainブランチへの**push**を起点として成功した後に`workflow_run`で起動する。forkからのPRでの誤発火を防ぐため、`workflow_run`イベントが`push`由来かつ`head_repository`が本リポジトリであることを確認する。`workflow_dispatch`での手動実行はブランチを問わず許可する(マージ前のブランチから試し打ちできるように)

`deploy.yml`の手順:

1. `npm run build` でWorkerとSPAをビルドする。
2. `npm run db:remote` で本番D1にマイグレーションを適用する。
3. `cf deploy --prebuilt` でビルド済みの成果物をデプロイする。

`cf d1 migrations apply` はデータベースIDを受け取り、既定でリモートを更新する。ローカルでは必ず `npm run db:local` を使う。どちらも `cloudflare.config.ts` のDB設定を参照する。

Discord用の3つの値はWorkers Secretsに登録済みであることが前提。`bindings.secret()` は名前だけを宣言する。値の更新はCloudflareダッシュボードで行う。

列やテーブルを削除するときは、先に参照を取り除いたWorkerをデプロイし、成功を確認してから別のPRで削除する。

マイグレーション適用を`cf deploy --prebuilt`より必ず先に実行する。新しい列を前提にしたコードが先にデプロイされると、マイグレーション未適用の本番D1に対してエラーになるため。

## バックアップと無料枠

- **バックアップ**：D1は定期的にダンプする。R2はゲーム写真のみを保持し、失われても再登録できる範囲として扱う
- **無料枠**：Workersは1日10万リクエスト、D1はストレージ5GB、読み取り500万行/日、書き込み10万行/日、R2はストレージ10GB(取り出し課金なし)。この規模の利用はどれも十分小さい。写真をブラウザ側で縮小する前提が崩れるとR2の消費が急増するため、その点だけ注意する
- **退会者**：Discordサーバーを抜けたメンバーの登録は自動では削除しない。ゲームの情報自体は会にとって有用なので残し、必要に応じて管理者が`status`を`retired`にする
