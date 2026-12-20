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
