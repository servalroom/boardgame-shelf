# テスト方針

## 自動テスト

`@cloudflare/vitest-plugin`を使い、Miniflare上でD1/R2バインディングを実際に動かした状態でテストする(モックではなく、Workers環境そのものに近い形で検証する)。vitest 5が必要。

対象は主にサーバー側の純粋ロジックと、DB/R2を絡めた統合的な挙動。

- セッションのハッシュ化と検証ロジック、セッション期限切れ・自動延長
- 所有者/登録者/adminの認可判定
- 論理削除後にゲーム一覧へ出てこないこと
- 写真の枚数上限とサイズ上限のバリデーション
- タグの新規作成と付与、同名タグの再利用
- Discord Interactions(`/shelf`)の署名検証(正しい鍵/不正な鍵/改ざん)と、人数・online/realでの絞り込み

Discord側とのやり取り(トークン交換、guilds/membersの呼び出し)は`fetch`をモックして、成功/404(未参加)/エラー時の分岐を検証する。

人数絞り込みの判定(条件式は`.agents/data-model.md`参照)はサーバー側ではなくクライアント側の純粋ロジック(`src/client/game-filter.ts`)であり、`src/client/*.test.ts`(`bgg`/`bga`/`game-filter`/`game-form`/`game-format`)として検証する。`vitest.config.ts`に`test.include`の指定が無いため、これらのクライアント側テストもサーバー側と同じ`cloudflareTest`プール(Miniflare上)で実行されている。純粋関数のみを対象にしている今は問題ないが、DOMやReactコンポーネントのテストを書く場合は`projects`でプールを分ける必要がある。Reactコンポーネント自体のテストは当面未整備の想定で、`@testing-library/react`の導入は画面数が増えて壊れやすくなったら検討する。

```bash
npm test
```

テストは Git 管理下の `cloudflare.config.ts` を直接読む。`vitest.config.ts` の Miniflare bindings でテスト用の値を渡すため、ローカルの `.dev.vars` は不要。

## 手動検証(実装時に整備)

### 1. ビルドと起動

```bash
mise run setup
mise run dev  # ローカルD1を更新し、HMR対応のクライアントとAPIを起動
```

`http://localhost:8787` で画面とAPIを同時に確認できる。別プロセスが8787番を使用中の場合は起動に失敗する。ビルド後は `mise exec -- node_modules/.bin/cf deploy --prebuilt --dry-run` でアップロードせずにデプロイ設定を確認できる。

### 2. API直叩き

```bash
curl -s http://localhost:8787/api/health
curl -s http://localhost:8787/api/games | python3 -m json.tool
```

未ログイン状態での401、Origin不一致時の403あたりはcurlで機械的に確認できる。

### 3. Discord OAuth2の実機確認

対象Discordサーバーの参加、OAuth2アプリのClient ID/Secret、Redirect URIを設定した上で通しの確認を行う。あわせて`__Host-`Cookieのdev環境での挙動も検証する。

### 4. ブラウザでの見た目確認

Playwrightは依存には含めず、検証用のスクラッチディレクトリで都度使う想定とする。
モバイル幅(390x844)での一覧、詳細、フォームのレイアウト崩れ、写真アップロードのプレビュー表示を確認する。

### スコアボードの確認項目

- [ ] ゲーム一覧から作成、ゲーム詳細から作成、自由入力を試し、同名の自由入力がゲーム一覧の履歴に混じらない。
- [ ] 同じ招待URLで再戦・ゲーム変更ができる。観戦者は人数に入らず、参加・観戦を切り替えられる。
- [ ] オーナー以外の参加者が全員確定後に発表できる。一般の観戦者は API でも発表・再戦・変更できない。
- [ ] 確認ダイアログをキャンセルしても履歴が増えない。複数人の同時発表・次戦開始でも履歴・対戦が重複しない。
- [ ] 「最後に公開」の発表前は他人の点数を取得できず、常時公開では保存済み得点だけを共有する。負数・小数・同率1位・全員同点を確認する。
- [ ] 卓上の発表画面は次戦に同期し、固定URLは以前の結果を表示し続ける。終了・失効後も卓の履歴は残る。
- [ ] 絞り込み済みの2ページ目・卓・共有URLの各経路で戻り先とリンクの重複を確認する。
- [ ] 常時公開で10点を保存し、クリアして再度10点を直接保存する。入力欄が空になり、5点を足すと15点になる。保存に失敗した場合は入力内容を保持する。
- [ ] 「最後に公開」で同じ参加者の端末Aに入力途中の値を残し、端末Bで別の点数を確定する。端末Aで「修正する」を押すと端末Bの確定値から計算できる。
- [ ] ゲーム詳細から卓を選んだ後に別端末で再戦を開始する。元の端末で開始すると競合の案内と最新の卓が表示され、設定は再送されない。
- [ ] 端末を日本以外のタイムゾーンに設定しても、履歴一覧と結果詳細の発表日時が日本時間で一致する。

## CI

GitHub Actionsは`ci.yml`と`deploy.yml`の2ワークフローに分かれる。

- `ci.yml`：push・PR時に`check` → `typecheck` → `test` → `build`を実行する
- `deploy.yml`：`ci.yml`がmainブランチへの**push**を起点として成功した後に`workflow_run`で起動し、D1マイグレーション適用と`cf deploy --prebuilt`を自動で行う。forkからのPRでの誤発火を防ぐため、`workflow_run`イベントが`push`由来であることと`head_repository.full_name`の両方を確認する(詳細は`.agents/operations.md`)
