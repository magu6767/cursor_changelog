# Cursor Changelog Sync (TypeScript)

Cursor 公式 Changelog を Notion データベースに同期するツール。

[Notion SDK for JavaScript](https://github.com/makenotion/notion-sdk-js) を使用しています。

## セットアップ

### 1. 依存関係のインストール

```bash
cd cursor_changelog
npm install
```

### 2. 環境変数の設定

プロジェクトルートに `.env` ファイルを作成し、以下の環境変数を設定してください：

```bash
NOTION_API_KEY=secret_xxxxx
NOTION_CURSOR_DATASOURCE_ID=xxxxx  # Notion SDK v5 では data_source_id を使用
NOTION_MENTION_USER_ID=xxxxx        # オプション: メンションするユーザーID
```

**メンション機能について**:
- `NOTION_MENTION_USER_ID`を設定すると、新しいエントリが追加された際に指定したユーザーをメンションしたコメントが自動的に追加されます
- コメント形式: 「Cursorのアップデート - {ページ名} @{メンション}」
- ユーザーIDは`npm run sync`を実行すると表示されるユーザー一覧から取得できます

### 3. Notion データベースの準備

以下のプロパティを持つデータベースを作成してください：

| プロパティ名 | タイプ | 説明 |
|------------|--------|------|
| Name | タイトル | エントリ名 |
| Date | 日付 | 公開日 |
| Version | セレクト | バージョン（例: `2.1`） |
| Summary | テキスト | 冒頭サマリ |
| Highlights | テキスト | 箇条書き（任意） |
| Slug | テキスト | `/changelog/xxx` の末尾 |
| Link | URL | 元記事へのリンク |

### 4. Integration をデータベースに接続

Notion データベースを開き、右上の「...」→「接続」から Integration を追加してください。

## 使い方

### Dry Run（Notion に書き込まない）

```bash
npm run sync:dry-run
```

### 同期を実行

```bash
npm run sync
```

### オプション

```bash
# ページ数を指定（デフォルト: 1）
npm run sync -- --pages 2

# 最大エントリ数を指定（デフォルト: 10）
npm run sync -- --max-entries 20

# Dry Run
npm run sync -- --dry-run
```

## ビルド

```bash
npm run build
```

ビルド後は `dist/` ディレクトリに JavaScript ファイルが生成されます。

## 機能

- ✅ Cursor公式Changelogの自動取得
- ✅ Notionデータベースへの自動同期
- ✅ 重複チェック（Slugベース）
- ✅ メンション機能（オプション）
- ✅ Dry Runモード

## ファイル構成

```
cursor_changelog/
├── src/
│   ├── index.ts      # メインスクリプト
│   ├── fetcher.ts    # Changelog 取得ロジック
│   ├── notion.ts     # Notion 同期ロジック（メンション機能付き）
│   └── types.ts      # 型定義
├── package.json
├── tsconfig.json
├── .gitignore
└── README.md
```

## GitHub Actions

このツールはGitHub Actionsでも自動実行されます（`.github/workflows/cursor-changelog-sync.yml`）。

必要なGitHub Secrets:
- `NOTION_API_KEY`
- `NOTION_CURSOR_DATASOURCE_ID`
- `NOTION_MENTION_USER_ID`（オプション）

