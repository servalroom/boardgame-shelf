# 認証と認可

## Discord OAuth2の流れ

要求するスコープは`identify`と`guilds.members.read`の二つ。
後者は、対象サーバーに参加しているかどうかの確認に使う。

1. `GET /auth/login`: `state`とPKCEの`code_verifier`を生成し、HttpOnly Cookieに保存してDiscordの認可画面へリダイレクトする
2. `GET /auth/callback`: Cookieの`state`とクエリの`state`を突き合わせ、一致しなければ拒否する
3. 認可コードを`code_verifier`とともにトークンエンドポイントへ送り、アクセストークンを得る
4. そのトークンで`GET /users/@me/guilds/{DISCORD_ALLOWED_GUILD_ID}/member`を呼び、404ならサーバー未参加としてログインを拒否する
5. `users`テーブルへupsertする。DiscordのユーザーIDが主キーになる
6. セッションを発行してCookieに載せ、トップページへリダイレクトする

Discordのアクセストークンとリフレッシュトークンは保存しない。
参加確認はログイン時に一度行えば足り、保持すると漏洩時の被害が広がるためである。

サーバーを抜けたメンバーのセッションは、最長でセッション有効期限まで生き残る。
即時に締め出したいときは、管理者が`sessions`から該当行を削除する(専用の管理UIは用意せず、D1コンソールやSQLでの操作を想定する)。

### ログイン後の元URL復帰

未ログインで`/games/:id`等を直接開いた場合、ログイン後に元のURLへ戻す(`src/client/routes/RequireAuth.tsx`)。

1. `RequireAuth`が未ログインを検知したら、`sessionStorage`の`postLoginRedirect`キーに現在のパス+クエリ文字列を保存し、`/login`へ遷移する
2. ログイン成功後、`RequireAuth`が認証済みになったタイミングで`postLoginRedirect`を読み、値があれば削除してからそこへ遷移する

Discord OAuth2は別オリジンを経由するフルページ遷移になるため、React Routerのnavigation stateではなく`sessionStorage`を使う。

## セッション

ランダムな32バイトの値をbase64urlで符号化してCookieに入れ、D1にはそのSHA-256ハッシュだけを保存する(`sessions.id_hash`)。

- **Cookie名**：`session`。本番(https)では`__Host-`プレフィックスが付き、実質`__Host-session`になる
- **属性**：`HttpOnly; Secure; SameSite=Lax; Path=/`
- **有効期限**：30日。アクセスのたびに残り7日を切っていれば延長する

`__Host-`プレフィックスは、Secure属性必須、Domain属性禁止、Path=/必須という制約を伴う。
`wrangler dev`のhttp://localhost環境ではこの制約によりCookieが保存されない可能性があるため、dev環境では`Secure`を外した別名Cookieにフォールバックする。

CSRF対策はSameSite=Laxに加えて、更新系リクエスト(POST/PATCH/DELETE)で`Origin`ヘッダが自サイトと一致することを確認する。

## 権限

役割は二つだけ。

- **member**：ログインできる全員。閲覧は全件、作成は自由、更新と削除は自分が所有者または登録者になっているゲームのみ
- **admin**：加えて他人の登録も更新や削除ができる。荒れた投稿の後始末と、退会者の登録の整理に使う

初期の管理者は、環境変数`DISCORD_ADMIN_IDS`(カンマ区切り)で指定する。
初回ログイン時の`users`行作成時にのみ`role`へ反映され、以後のログインでは上書きしない(`DISCORD_ADMIN_IDS`を後から変更しても、既存ユーザーの`role`には影響しない)。
以後の昇格や降格は管理者がD1を直接操作する想定で、管理UIは用意しない。

認可チェックは各APIハンドラでリクエストごとに行う。
ミドルウェアがHonoの`c.set("user", ...)`でユーザーを注入し、ルートハンドラ側で`c.get("user")`を使って所有者判定とadmin判定を行う方針である。
