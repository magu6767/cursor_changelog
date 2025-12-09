/**
 * Cursor Changelog を Notion に同期するメインスクリプト
 */

import * as dotenv from "dotenv";
import { CursorChangelogFetcher } from "./fetcher";
import { NotionChangelogDB } from "./notion";
import { SyncOptions } from "./types";

// .env ファイルを読み込み（ルートディレクトリから）
dotenv.config({ path: "../.env" });

function parseArgs(): SyncOptions {
  const args = process.argv.slice(2);
  const options: SyncOptions = {
    pages: 1,
    maxEntries: 10,
    dryRun: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--pages" && args[i + 1]) {
      options.pages = parseInt(args[i + 1], 10);
      i++;
    } else if (arg === "--max-entries" && args[i + 1]) {
      options.maxEntries = parseInt(args[i + 1], 10);
      i++;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    }
  }

  return options;
}

function validateEnvironment(requireNotion: boolean): boolean {
  const missing: string[] = [];

  if (requireNotion) {
    if (!process.env.NOTION_API_KEY) {
      missing.push("NOTION_API_KEY");
    }
    if (
      !process.env.NOTION_CURSOR_DATASOURCE_ID &&
      !process.env.NOTION_CURSOR_DATABASE_ID &&
      !process.env.NOTION_DATABASE_ID
    ) {
      missing.push("NOTION_CURSOR_DATASOURCE_ID（または NOTION_CURSOR_DATABASE_ID）");
    }
  }

  if (missing.length > 0) {
    console.error("❌ 以下の環境変数が設定されていません:");
    for (const v of missing) {
      console.error(`  - ${v}`);
    }
    return false;
  }

  return true;
}

async function main(): Promise<void> {
  const options = parseArgs();

  if (!validateEnvironment(!options.dryRun)) {
    process.exit(1);
  }

  console.log("=".repeat(60));
  console.log("Cursor Changelog Sync (TypeScript)");
  console.log("=".repeat(60));
  console.log(
    `🔍 Fetching changelog entries (pages=${options.pages}, limit=${options.maxEntries})`
  );

  const fetcher = new CursorChangelogFetcher();
  const entries = await fetcher.fetchEntries({
    pages: options.pages,
    maxEntries: options.maxEntries,
  });

  if (entries.length === 0) {
    console.log("⚠️  Changelog エントリが取得できませんでした");
    process.exit(1);
  }

  console.log(`✅ ${entries.length}件のエントリを取得しました`);

  if (options.dryRun) {
    console.log("\n📄 Dry run 結果（Notion 未書き込み）");
    for (const entry of entries) {
      const date = entry.publishedAt.toISOString().split("T")[0];
      const version = entry.version || "N/A";
      console.log(`- ${date} [${version}] ${entry.title}`);
    }
    return;
  }

  console.log("\n📤 Notion へ同期中...");
  const notionDb = new NotionChangelogDB();
  
  // デバッグ: プロパティ一覧を表示
  if (process.env.DEBUG_PROPERTIES === "true") {
    await notionDb.getProperties();
  }
  
  const created = await notionDb.syncEntries(entries);

  if (created.length === 0) {
    console.log("ℹ️  新規エントリはありませんでした");
  } else {
    console.log(`\n✅ ${created.length}件のエントリを追加しました`);
  }

  console.log("\n✨ 完了");
}

main().catch((error) => {
  console.error("❌ エラーが発生しました:", error);
  process.exit(1);
});

