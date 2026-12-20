# boardgame-shelf

## Development

```sh
mise trust
mise install --locked
mise run setup
mise run ci
```

ローカルで起動する場合は、リポジトリ直下の `.dev.vars` に次の値を設定し、`mise run dev` を実行する。テストだけなら設定不要。

```dotenv
DISCORD_CLIENT_SECRET=...
DISCORD_ALLOWED_GUILD_ID=...
DISCORD_ADMIN_IDS=...
```

`mise run dev` はローカルD1にマイグレーションを適用し、Cloudflare CLIとViteで画面とAPIを起動する。Discord OAuth2のリダイレクト先は `http://localhost:8787/auth/callback`。開発サーバーは8787番ポートを固定で使う。

- `npm run db:local` でローカルD1のみ更新する。既存のD1・R2データは引き続き `.wrangler/state` に保存する。
- `npm run build` でWorkerとSPAを `.cloudflare/output/` に出力する。
- `mise exec -- node_modules/.bin/cf deploy --prebuilt --dry-run` でビルド済みの成果物を送信せずに確認できる。

`npm run db:remote` は本番D1を更新するため、通常はデプロイ用のGitHub Actionsでのみ実行する。
