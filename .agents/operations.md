# 運用

## 環境変数とバインディング

Git 管理する `wrangler.jsonc` には D1・R2 のバインディング、Discord の Client ID と公開鍵を記載する。実際のシークレット値は記載しない。

| 設定 | 保存先 | 用途 |
| --- | --- | --- |
| `CF_ACCOUNT_ID`、`CLOUDFLARE_API_TOKEN` | GitHub Actions Secrets | Wrangler の CI 認証と対象アカウントの指定 |
| `DISCORD_ALLOWED_GUILD_ID` | Workers Secrets | ログインとコマンドを許可するサーバー |
| `DISCORD_ADMIN_IDS` | Workers Secrets | 初回ログイン時の管理者判定。複数の場合はカンマ区切り |
| `DISCORD_CLIENT_SECRET` | Workers Secrets | Discord OAuth2。更新時は `wrangler secret put DISCORD_CLIENT_SECRET` を使う |

ローカルでは Discord 用の3項目を Git 管理外の `.dev.vars` に設定する。テストだけなら設定不要。コマンド登録スクリプト用の `DISCORD_GUILD_ID` には、Worker の `DISCORD_ALLOWED_GUILD_ID` と同じ値を指定する。

## `run_worker_first`の必要性

`wrangler.jsonc`の`assets`設定:

```jsonc
"assets": {
  "directory": "./dist",
  "binding": "ASSETS",
  "not_found_handling": "single-page-application",
  "run_worker_first": ["/api/*", "/auth/*", "/img/*"]
}
```

`not_found_handling: "single-page-application"`は、静的アセットに一致しない全パスを`index.html`にフォールバックさせるSPA向けの設定である。これを`run_worker_first`無しで使うと、`/api/*`や`/auth/*`のようなWorker側で処理すべきパスまで先に静的アセット探索が走り、該当ファイルが無いために`index.html`へフォールバックしてしまい、APIが常に200のHTMLを返す不具合になる(`c3bd976`で実際に踏んだ)。`run_worker_first`に該当プレフィックスを列挙することで、それらのパスは静的アセット探索より先にWorkerのコード(Honoルーティング)を通すようになる。

## デプロイ

GitHub Actionsは`ci.yml`と`deploy.yml`の2ワークフローに分かれる。

- `ci.yml`：push・PR時に`check` → `typecheck` → `test` → `build`を実行する
- `deploy.yml`：`ci.yml`がmainブランチへの**push**を起点として成功した後に`workflow_run`で起動する。forkからのPRでの誤発火を防ぐため、`workflow_run`イベントが`push`由来かつ`head_repository`が本リポジトリであることを確認する。`workflow_dispatch`での手動実行はブランチを問わず許可する(マージ前のブランチから試し打ちできるように)

`deploy.yml`の手順:

1. `npm run build`でクライアントをビルド
2. `wrangler d1 migrations apply boardgame-shelf --remote`でD1マイグレーションを適用
3. `wrangler deploy` でコードを反映する。Discord 用の3項目は Workers Secrets から引き継ぐ。

`wrangler.jsonc` の `secrets.required` にある3項目が Worker に登録済みであることが前提。移行時は初回デプロイ後に `wrangler secret list` で登録名を確認し、Discord ログインと `/shelf` の動作を確認してから、GitHub 側の旧設定を削除する。以降は値の変更時だけ Workers Secrets を更新する。`wrangler secret put` は本番に即時反映される。

マイグレーション適用を`wrangler deploy`より必ず先に実行する。新しい列を前提にしたコードが先にデプロイされると、マイグレーション未適用の本番D1に対してエラーになるため。

## バックアップと無料枠

- **バックアップ**：D1は`wrangler d1 export`で定期的にダンプする。R2はゲーム写真のみを保持し、失われても再登録できる範囲として扱う
- **無料枠**：Workersは1日10万リクエスト、D1はストレージ5GB、読み取り500万行/日、書き込み10万行/日、R2はストレージ10GB(取り出し課金なし)。この規模の利用はどれも十分小さい。写真をブラウザ側で縮小する前提が崩れるとR2の消費が急増するため、その点だけ注意する
- **退会者**：Discordサーバーを抜けたメンバーの登録は自動では削除しない。ゲームの情報自体は会にとって有用なので残し、必要に応じて管理者が`status`を`retired`にする
