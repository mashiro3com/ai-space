# AI Space

AI と共同でページやワークスペースを編集し、変更内容を確認・承認・復元できるローカル MVP。

**TypeScript · Cloudflare Workers · D1**

---

「AIが手を動かす、人は内容を見る・承認する・戻す」を試すローカルMVPです。
初期状態は空の非公開ページで、共通の見出し・テキスト・一覧・表をAIが組めます。家族の伝言板と個人ニュースは従来のサンプルとして残っています。AIが返す任意のHTMLやJavaScriptは実行しません。

## 起動

Node.js 22.12以降（検証環境：24）。ZIPを展開して、その中のフォルダーで実行します。

    npm ci

PowerShell:

    Copy-Item .dev.vars.example .dev.vars
    npm run dev

macOS / Linux:

    cp .dev.vars.example .dev.vars
    npm run dev

ブラウザで http://127.0.0.1:8787 を開き、「ローカルデモに入る」を押します。標準スクリプトは Cloudflare アカウントに接続せず、WranglerのローカルWorkerとローカルD1だけを起動します。デモログインは公開環境で有効にしないでください。

## すぐ試せる順番

0. 「新しいスペース」で名前だけ入れると **空のページ** を作成。AI接続を発行し、MCP の add_block で見出しや表を置けます。詳しくは [UIプレイブック](docs/UI-PLAYBOOK.md)。
1. 「以前のサンプルから始める」を開いて **家族の伝言板** を作成。「伝言を投稿」で試しに1件投稿します。公開操作はありません。「家族」からログイン用メールアドレスに閲覧・投稿を許可できます。メールは送信されません。
2. 同じサンプル欄から **個人ニュース** を作成。「AI接続」で編集可能な接続トークンを発行します。秘密は一度だけ表示されます。
3. 対応MCPクライアントから HTTP の /mcp に接続し、 get_page で現在の版を取り、 apply_change で記事を追加。手早い動作確認には後述の自動テストも使えます。
4. 「内容」の「更新を読み込む」で下書きを確認し、公開する版を選びます。公開ページは同じ設備で表示しますが、公開時点のコピーだけを読み、AIが下書きを変えても自動で更新しません。
5. 「変更履歴」で旧版を見て必要なら復元。「AI接続」で取り消すと、その接続のリクエストは拒否されます。

## 接続の契約

MCP（Streamable HTTP）: http://127.0.0.1:8787/mcp 。認証ヘッダーは Authorization: Bearer とトークンです。クライアントの秘密設定や環境変数から読み込み、トークンをチャット・URL・共有設定ファイルに貼らないでください。Codex CLIのMCP設定は url と bearer_token_env_var を使えます。Cloudflare認証を含む公開接続、特定AIクライアントの実機連携はこのプレビューでは実施していません。

ツールは get_page({spaceId}) と apply_change({spaceId, expectedRev, change}) のみ。読み取り専用接続には更新ツールを出しません。サーバー側でもスペース・操作・期限・失効を検証します。MCP以外のローカル試験用に GET /api/agent/page と POST /api/agent/change もあります。HTTP更新例のJSON：

    {
      "spaceId": "<発行したスペースID>",
      "expectedRev": 1,
      "change": {
        "op": "add",
        "entry": {"title": "朝市のお知らせ", "body": "土曜の朝、駅前広場で開催。"}
      }
    }

update は項目 id と entry（差分）を、view は list または table を指定します。409なら現在の版を読み直してから再試行。公開・公開取り下げ・家族の許可・履歴復元・トークン管理は人間の所有者セッション専用です。トークンはスペースごと（スペースはこの版では1コレクション）、1/7/30日で、サーバーは高エントロピー秘密のハッシュだけを保存します。

## 検証コマンド

別のターミナルで、上のローカルWorkerが起動している状態で：

    npm run check
    npm test

実ブラウザ試験は Playwright Chromium を用います。Chromiumが既にある場合は CHROMIUM_PATH に実行ファイルを指定できます。指定しない場合は Playwright 用の Chromium を別途用意してください（例: npx playwright-core install chromium）。

    npm run test:ui

UI試験はローカルD1に試験スペースを追加します。現実の家族データ・公開環境を使わないでください。スクリーンショットの出力が必要なら AI_SPACE_SNAPSHOTS に出力先ディレクトリを設定します。

## 本番に持ち出す前の範囲

- Google OIDC ログインの実装（Google公開鍵による署名、issuer、audience、期限、nonce、PKCE、state、メール確認、メール許可リスト）を含めています。ただし、**本物のGoogleログインや本番Cloudflareは未検証**です。公開前には別途結合確認が必要です。
- HTTPS・本番の APP_ORIGIN・GOOGLE_CLIENT_ID・GOOGLE_CLIENT_SECRET・ALLOWED_EMAILS（カンマ区切り）が必要です。Google側には正確な HTTPS の /auth/callback を登録し、D1プレースホルダーを本物のバインディングへ替えます。秘密はCloudflare側の秘密管理へ置き、DEMO_AUTH は設定しません。プロジェクトの既定値では本番デプロイしません。
- 家族はGoogleの許可リストと個別スペースの家族許可の両方が必要です。許可は画面で行い、招待メールの送信・自動登録はしません。家族の権限は閲覧と伝言の追加のみです。
- AIは記事や伝言を外部モデルに渡せます。家族のデータを扱う接続は、目的とアクセス範囲を確認してから作ってください。
- 空ページは10部品、各一覧・表12件まで。従来サンプルは単一コレクション・50項目まで。任意の部品・ページビルダー・高度な権限・自動掲載・MCP OAuthは含めていません。公開運用前に、レート制限、アカウント運用、ログ・バックアップ・保持期間を確認してください。

参考：[Wranglerでの開発とテスト](https://developers.cloudflare.com/workers/development-testing/) · [Cloudflare D1 API](https://developers.cloudflare.com/d1/worker-api/d1-database/) · [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)

UIの部品とモーション出典は [docs/UI-PLAYBOOK.md](docs/UI-PLAYBOOK.md) を参照。
