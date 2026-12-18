# AI Space UI — 共通部品と演出

**内容はAI、見た目と操作の基準はアプリ。** AIに任意のHTML・CSS・JavaScriptを許可せず、既存の型付きデータを共通部品で表す。

## 新しい道具に使うもの

- 一覧／表：共通の Blocks。AIが `change: { "op": "view", "view": "list" }` または `"table"` を選べる。行の追加・更新は既存の型付き操作だけ。一覧と表の絞り込みは閲覧者のローカル操作で、保存されたデータを書き換えない。
- MomentTabs：同じ画面内の少数のビュー。巨大な動きではなく選択面だけが横に移動する。矢印・Home・Endでも選べる。移動する面は装飾で、ボタンには実際の選択状態を付ける。
- CopyMoment：明示的なコピー操作への成功表示。コピーAPIが失敗したときは成功表示を出さず、手動コピーを案内。トークンは操作後もチャットやログへ送らない。
- ConfirmMoment：本当に状態が変わる確認。一番安全な「キャンセル」に初期フォーカス。Escで閉じ、操作元へフォーカスを戻す。プレビューや一覧の切り替えには出さない。
- 外観：自動／ライト／ダークを閲覧端末に保存する。ページのデータ・AIの接続・公開版には影響しない。好みに応じて動きを止めたり透明度を下げたりする。

ガラスは上部ナビ、サイドバー、選択と確認の操作層に限定。記事・伝言・フォームの背面は不透明。外部フォント・画像・スクリプト・実行時依存を追加していません。

## 参考とコード出典

- [UI Moments](https://github.com/guanmo-ai/ui-moments/tree/a82d4693aa965034e676f0abf3bd4fcbdac8243c) の Leaf Tabs と Copy Button の選択面移動／アイコン遷移のCSSを、小さくReact用に移植しました。元のデモサイトや third-party 実装は同梱していません。原作著作権・MIT許諾全文は [licenses/UI-MOMENTS-MIT.txt](licenses/UI-MOMENTS-MIT.txt)。
- [dickwu/apple-design-skill](https://github.com/dickwu/apple-design-skill) の設計資料と [Apple HIG: Materials](https://developer.apple.com/design/human-interface-guidelines/materials) を参考にしたWeb向けの独自スタイルです。Appleのネイティブ材質は実行していません。
- Table は [shadcn/ui のレジストリ実装](https://github.com/shadcn-ui/ui/blob/b19754fa65a9b47d361d1c4c3d4167505fdaf41c/apps/v4/registry/new-york-v4/ui/table.tsx) のネイティブHTMLと data-slot 構造を [src/ui/Table.tsx](../src/ui/Table.tsx) に移植。TailwindやレジストリMCPを実行時の依存に足さず、AI Space の既存テーマを使用しています。 [MIT許諾](licenses/SHADCN-MIT.md)。

## 空ページの組み立て

新規作成の既定は非公開の空ページ。テンプレートの選択は不要。旧サンプルは折りたたみからだけ明示選択できます。
既存の MCP `apply_change` は、空ページで次の型付き操作を受け付けます。

| 操作 | 内容 |
|---|---|
| add_block | heading / text / records を末尾に置く |
| replace_block | IDを維持して1部品を置き換える |
| remove_block | IDで1部品を取り除く。旧版は履歴に残る |
| order_blocks | 今あるIDをすべて1回だけ並べる |
| add_block_record | records 1個に1件追加 |

```json
{
  "op": "add_block",
  "block": {
    "type": "records",
    "title": "今週の予定",
    "view": "table",
    "entries": [{"title": "土曜", "body":"朝10時に集合"}]
  }
}
```

上記を `apply_change` の `change` に渡します。外側の `spaceId` と `expectedRev` は `get_page` の結果を使用。
1ページ10部品、一覧・表は1部品12件。AIにスペースを新規作成する権限、公開、任意のHTML・CSS・JavaScript、自由配置はありません。フォーム部品は含みません。公開を選ぶのは所有者で、現在の下書きではなくその時点の版を保存します。
