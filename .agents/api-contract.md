# API仕様

型定義の正は`src/shared/types.ts`とする。
ここでは概要のみ記す。

API(`/api`配下)はJSONでやり取りする。
認証系(`/auth`配下)は主にリダイレクトで、エラー時のみJSONを返す場合がある。
画像配信(`/img/*`)は画像バイナリを直接返す。

## エンドポイント一覧

| メソッドとパス | 用途 | 認証 | 成功時レスポンス |
| --- | --- | --- | --- |
| `GET /auth/login` | Discord認可画面へリダイレクト | 不要 | `302` リダイレクト |
| `GET /auth/callback` | OAuth2コールバック。セッション発行後トップへリダイレクト | 不要 | `302` `/`へリダイレクト |
| `POST /auth/logout` | セッション破棄 | 要 | `204` ボディ無し |
| `GET /api/health` | 死活監視用 | 不要 | `200 text/plain "ok"`固定 |
| `GET /api/me` | ログイン中のユーザー情報。未ログインなら401 | 要 | `200` + `User` |
| `GET /api/users` | メンバー一覧(`id`と`displayName`のみ)。所有者の選択と絞り込みに使う | 要 | `200` + `Member[]` |
| `GET /api/games` | ゲーム一覧 | 要 | `200` + `GameListItem[]` |
| `POST /api/games` | ゲーム登録。`ownerId`未指定なら登録者自身が所有者になる | 要 | `201` + `Game` |
| `PUT /api/games/:id/played` | 自分のプレイ経験を登録 | 要 | `200` + `PlayExperience` |
| `DELETE /api/games/:id/played` | 自分のプレイ経験を解除 | 要 | `200` + `PlayExperience` |
| `GET /api/games/:id` | ゲーム詳細。写真の一覧を含む | 要 | `200` + `GameDetail` |
| `PATCH /api/games/:id` | ゲーム更新。所有者、登録者、adminのみ。`ownerId`で所有者を付け替えられる | 要 | `200` + `Game` |
| `DELETE /api/games/:id` | ゲーム削除(論理削除)。所有者、登録者、adminのみ | 要 | `204` ボディ無し |
| `POST /api/games/:id/photos` | 写真の追加 | 要 | `201` + `GamePhoto` |
| `DELETE /api/photos/:id` | 写真の削除 | 要 | `204` ボディ無し |

`GET /auth/callback`はcode・state・Cookieの欠落やstate不一致なら`400`、対象サーバー未参加なら`403`で、理由とトップへのリンクを含むHTMLを返す。
診断情報にはエラーコード、HTTPステータス、発生日時（UTC）のみを表示し、コピーできる。
それ以外のDiscord API障害(トークン交換やユーザー取得の失敗)なら、`302`で`/?error=login_failed`へリダイレクトする。
ブラウザのフルページ遷移で、この応答がそのままユーザーに見える。

`GET /api/games`は`GameListItem[]`を、`GET /api/games/:id`は`GameDetail`を返す。一覧・詳細ともに本人の `playedByMe` を含み、詳細には `photos` と `playedMembers` も含む。

プレイ済みの判定は本人の手動登録と、発表済みの `score_matches` の参加履歴の和集合を使う。`game_id` と `state.players[].id` で照合し、得点や表示名は使わない。ゲームIDなし、ユーザーIDなし、未登録のユーザーは除外する。履歴の変更は次の取得時に反映される。

`PlayExperience` と詳細の `hasPlayHistory` は本人が対象ゲームの発表済み対戦に参加したことを表す。履歴がある場合、PUT は手動登録を追加せず現在の状態を返す。DELETE は既存の手動登録を保持し、409 を返す。

プレイ経験の登録・解除は冪等で、リクエストボディは不要。ゲームの所有者や権限に関係なくセッション本人だけを対象にする。`PlayExperience` は `playedByMe`、`hasPlayHistory` と表示名順の `playedMembers` (id、displayName、avatarUrl) を返す。
一覧にはサムネイル1枚分のURLを含める。更新前から開いている画面との互換性のため、一覧・詳細では `tagNames`、詳細ではさらに `tags` を空配列で返す。
最大でも1000件程度なので、ページングを入れず全件を返し、キーワード・人数・所有者・プレイ経験の絞り込みはすべてクライアント側で行う。
往復が減って体感が速くなり、実装も減る。
件数が増えて重くなったら、`(created_at, id)`を鍵とするカーソルページングに切り替える。

表示名はDiscordの名前をそのまま使うため、表示名変更用のエンドポイントは持たない。
「そのメンバーの棚」も専用エンドポイントを設けず、`GET /api/games`の結果をクライアント側で所有者絞り込みして表す。

`GET /api/users`は、登録フォームで所有者を選ぶために必要なので置く(まだ1件も登録していないメンバーは`GET /api/games`の結果に現れないため、そこからは導けない)。
返すのは`id`と`displayName`だけで、`role`等の内部情報は含めない。
`users`テーブルを絞り込まずそのまま返すため、Discordサーバーを既に脱退したメンバーの行も含む(退会者の登録は残す方針のため。`.agents/architecture.md`参照)。

`POST /api/games`と`PATCH /api/games/:id`は`ownerId`を受け取れる。
他人の持ち物を代理で登録や修正するためのもので、指定できるのは`users`に存在するIDのみである(存在しなければ400)。
登録者(`registeredById`)は常にリクエストしたユーザー自身が入り、所有者を付け替えても変わらない。

`bggId`と`bgaSlug`は、クライアント側で数値IDまたはスラッグへ変換してから送信する(`src/client/bgg.ts`/`bga.ts`)。
BGGは数値文字列、またはURL(`boardgamegeek.com`配下の`/boardgame(|expansion|accessory)/{数値}/...`)から数値部分を抽出する。
BGAは`^[a-z0-9_-]{1,64}$`に一致するスラッグ、またはURL(`boardgamearena.com`配下)の`game`クエリパラメータから抽出する。
サーバー側ではURLの再パースはせず、抽出後の値をそのまま検証する(`bgaSlug`は同じ正規表現で再検証し、`bggId`は正の整数かどうかのみ確認する)。

## 写真アップロードの流れ

1. ブラウザ側でCanvasを使い、長辺1600pxまで縮小してJPEGへ再符号化する
2. `POST /api/games/:id/photos`へ送る。枚数とサイズの上限は`src/shared/constants.ts`が正(現在値は`.agents/architecture.md`の決定事項を参照)
3. Workerが先頭バイトを見て画像形式を確認し、R2へ`put`する
4. `game_photos`に行を追加する

配信は`GET /img/{r2_key}`をWorkerが受け、R2から読んで返す。
キーにはUUIDが入っていて内容が変わらないため、`Cache-Control: public, max-age=31536000, immutable`を付ける。
R2バケットは直接公開せず、Worker経由に限定する。

`/img/*`は他の全ルートと異なり、`requireAuth`を通さない意図的な認証不要のcapability URLである。
R2キー(`games/{game_id}/{uuid}.jpg`)は推測困難なため、実害は「URLを知っていれば誰でも見られる」範囲に留まる。

## エラー規約

- 認証必須のエンドポイントでセッションが無効：`401 {"error": "..."}`
- 所有者/登録者/admin以外による更新や削除：`403 {"error": "..."}`
- 存在しないリソース：`404 {"error": "..."}`
- 入力値の検証エラー(必須項目欠落、文字数超過、写真の枚数/サイズ超過など)：`400 {"error": "..."}`
- その他(D1/R2起因の想定外エラー)：`500 {"error": "..."}`(個別のtry/catchで握りつぶさずそのまま返す方針)

エラーレスポンスの形は`{ error: string }`に統一する。

## スコアボードの得点項目

`GET /api/score/categories?game=:id` は登録ゲームの発表済み対戦のうち、直近の項目別入力で使った項目名を配列で返す。履歴がない場合は空配列、ゲームIDの指定がない場合は 400。

`POST /api/score/rooms` と `POST /api/score/rooms/:id` の `changeGame` では、「最後に公開」の場合だけ `categories` に発表順の項目名を指定できる。前後の空白を除いた1〜24文字の名前を重複なく2〜8件受け付ける。省略時は合計点を直接入力する。`rematch` は項目を引き継ぎ、全員の得点と内訳を消去する。

`score` では、項目があれば `breakdown` に各項目の得点を同じ順番の文字列配列で送る。項目がなければ従来の `value` に合計点を送る。両方の指定や項目数の不一致は 400。Worker が各得点を100倍した整数に変換して合計する。各項目と合計はどちらも負数可、整数12桁・小数2桁まで。

対戦の詳細では、発表前に確認・修正できるのは自分の得点と内訳だけ。`edit` で確定を取り消すと合計も内訳も消える。卓一覧の参加者情報と共有画面用の `/display` は内訳を含まない。発表後は結果詳細でも全員の合計と内訳を参照できる。

## Boardgame Layouts 連携

`https://cast.game.servalroom.com` の操作画面から `https://game.servalroom.com/api/v1/layouts` にアクセスする。Shelf にログインした同じブラウザで、追加ヘッダーなしの GET に `credentials: "include"` を指定する。Cookie は Shelf のホストにのみ送信する。WebSocket も同じ Origin とセッションを検証する。Origin 不一致は 403、未ログインまたはセッション失効は 401。通常の API には CORS を適用しない。

| パス | 応答 |
| --- | --- |
| `/games` | 全作品の配列。各要素は `Game` の `id`、`title`、`minPlayers`、`maxPlayers`、`playTimeMin`、`playTimeMax`、`thumbnailUrl`、`createdAt`（登録日時、Unix 秒）のみ。画像は Shelf 基準の相対 URL または null |
| `/rooms` | 観戦対象を選ぶための未発表の卓の配列。各要素は `roomId`、`matchId`、`roomName`、`title` |
| `/rooms/:roomId/matches/:matchId` | `roomId`、`matchId`、`version`、`roomName`、`title`、`gameRound`、`low`、`live`、参加順の `players`。各参加者は `displayName`、`ready` を持ち、常時公開の場合だけ `points`（100倍の整数、未入力は null）を持つ |
| `/rooms/:roomId/matches/:matchId/events` | WebSocket。指定した対戦の変更通知 `changed` だけを送る。発表・削除時は最後の通知の後にサーバーから切断する |

1. 対戦を選んだら WebSocket の接続完了を待たず、選択した対戦を GET する。ブラウザからは WebSocket 接続失敗時の HTTP ステータスを確認できないため、接続に失敗したときや切断されたときも GET で状態を確認する。
2. 接続直後、通知時、画面復帰時に再取得する。卓の期限切れは通知されないため、表示中は30秒ごとにも GET する。同じ対戦の新しい版だけを反映する。
3. 通常取得では通信断や認証失効時は得点と参加 QR を隠す。発表、対戦変更、卓の削除、期限切れは 410。401・403・410 では観戦を終了し、定期取得と再接続を止めてソケットを閉じる。再戦の観戦には新しい対戦を選び直す。

QR のリンクは Shelf の `/`、`/games/:id`、`/?maxMinutes=N`、`/score/rooms/:roomId` を使う。N は残り時間を分単位で切り捨てた正の整数とする。

### 発表と再戦の観戦

対戦詳細の GET に `?follow=1` を付けると、`gameId`、`endedAt`（発表時の Unix 秒）、`nextMatchId` と参加者の `avatarUrl` を追加する。いずれも未設定時は null。未発表の「最後に公開」では本人を含めて得点を送らない。発表後は全員の得点を返す。

得点項目を設定した「最後に公開」の対戦では、発表後の `?follow=1` 応答に限り、`categories` と各参加者の `breakdown` を追加する。たとえば `categories: ["基本", "減点"]` に対する `breakdown: [125, -250]` は1.25点と−2.5点を表し、`points` は −125 になる。参加者の順序は発表後も参加順を維持する。

発表後にソケットが閉じたら同じ GET で再戦を確認する。同じ卓の直後の未発表の対戦だけ、作品 ID が一致すれば `nextMatchId` を返す。両方とも手入力の場合はタイトルの完全一致で判定する。応答の得点は指定された対戦の発表時点のもの。次戦の取得と購読は新しい ID で行う。別作品への変更、次戦の発表、卓の削除・期限切れは 410。認証失効・権限喪失・410 で追従を終了する。

### 会場への観戦リクエスト

未発表の卓のオーナーだけが Shelf から `POST /api/score/rooms/:id/matches/:matchId/venue` を実行できる。同一 Origin と認証を必須とし、終了済み・再戦後の古い対戦は 409、削除・期限切れは 404 を返す。管理者にも代理送信を許可しない。

Layouts の操作画面は `/api/v1/layouts/venue/events` に読み取り専用の WebSocket で接続する。通知は `roomId` と `matchId` のみで、接続中の全操作画面に送る。保存や再配信は行わない。POST の応答の `sent` は少なくとも1つの接続へ送信したことを示し、テレビへの表示完了を保証しない。
