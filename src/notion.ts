/**
 * Notion API を使用して Changelog エントリを同期するモジュール
 */

import { Client, isFullPage } from "@notionhq/client";
import { CursorChangelogEntry } from "./types";

const MAX_RICH_TEXT_LENGTH = 1900;

function truncate(text: string, limit: number = MAX_RICH_TEXT_LENGTH): string {
  if (text.length <= limit) return text;
  return text.slice(0, limit - 1).trimEnd() + "…";
}

/**
 * Cursor Changelog 用の Notion データベースラッパー
 */
export class NotionChangelogDB {
  private client: Client;
  private dataSourceId: string;

  constructor() {
    const apiKey = process.env.NOTION_API_KEY;
    if (!apiKey) {
      throw new Error("NOTION_API_KEY が設定されていません");
    }

    // 新しい Notion API では data_source_id を使用
    const dataSourceId =
      process.env.NOTION_CURSOR_DATASOURCE_ID ||
      process.env.NOTION_CURSOR_DATABASE_ID ||
      process.env.NOTION_DATABASE_ID;
    if (!dataSourceId) {
      throw new Error("NOTION_CURSOR_DATASOURCE_IDを設定してください");
    }

    this.client = new Client({ auth: apiKey });
    this.dataSourceId = dataSourceId;
  }

  /**
   * Slug で既存エントリを確認
   * Notion SDK v5 では dataSources.query を使用
   */
  async entryExists(slug: string): Promise<boolean> {
    try {
      const response = await this.client.dataSources.query({
        data_source_id: this.dataSourceId,
        filter: {
          property: "Slug",
          rich_text: {
            equals: slug,
          },
        },
        page_size: 1,
      });
      return response.results.length > 0;
    } catch (error) {
      console.error(`⚠️  重複チェックエラー: ${error}`);
      return false;
    }
  }

  /**
   * データソースのプロパティ一覧を取得（デバッグ用）
   */
  async getProperties(): Promise<void> {
    try {
      const dataSource = await this.client.dataSources.retrieve({
        data_source_id: this.dataSourceId,
      });
      console.log("データソースのプロパティ:");
      if ("properties" in dataSource && dataSource.properties) {
        for (const [key, value] of Object.entries(dataSource.properties)) {
          console.log(`  - ${key}: ${JSON.stringify(value)}`);
        }
      }
    } catch (error) {
      console.error(`プロパティ取得エラー: ${error}`);
    }
  }

  /**
   * Notion に新規エントリを作成
   */
  async addEntry(entry: CursorChangelogEntry): Promise<any> {
    const properties: Record<string, unknown> = {
      Name: {
        title: [{ text: { content: truncate(entry.title, 200) } }],
      },
      Date: {
        date: { start: entry.publishedAt.toISOString().split("T")[0] },
      },
      Slug: {
        rich_text: [{ text: { content: entry.slug } }],
      },
      Summary: {
        rich_text: [{ text: { content: truncate(entry.summary) } }],
      },
      Link: {
        url: entry.url,
      },
    };

    if (entry.version) {
      properties.Version = {
        select: { name: entry.version },
      };
    }

    if (entry.highlights.length > 0) {
      const highlightText = entry.highlights.map((h) => `• ${h}`).join("\n");
      properties.Highlights = {
        rich_text: [{ text: { content: truncate(highlightText) } }],
      };
    }

    // ページを作成
    const createdPage = await this.client.pages.create({
      parent: { data_source_id: this.dataSourceId },
      properties: properties as any,
    });

    // ページ作成後にコメントを追加して通知をトリガー
    // これにより、ページが作成されたことが通知されます
    try {
      const mentionUserId = process.env.NOTION_MENTION_USER_ID;
      const richText: any[] = [];

      // 「Cursorのアップデート - {ページname} @ メンション」の形式
      richText.push({
        text: {
          content: `Cursorのアップデート - ${entry.title}`,
        },
      });

      if (mentionUserId) {
        // メンションを追加
        richText.push({
          text: {
            content: " @",
          },
        });
        richText.push({
          mention: {
            user: {
              id: mentionUserId,
            },
          },
        });
      }

      await this.client.comments.create({
        parent: { page_id: createdPage.id },
        rich_text: richText,
      });
    } catch (commentError) {
      // コメント追加に失敗してもページ作成は成功しているので続行
      console.warn(`⚠️  コメント追加に失敗しました（無視）: ${commentError}`);
    }

    return createdPage;
  }

  /**
   * まだ登録されていないエントリのみ Notion に保存
   */
  async syncEntries(
    entries: CursorChangelogEntry[]
  ): Promise<CursorChangelogEntry[]> {
    const created: CursorChangelogEntry[] = [];

    for (const entry of entries) {
      // Slug で重複チェック
      if (await this.entryExists(entry.slug)) {
        console.log(`⏭️  スキップ（既存）: ${entry.title}`);
        continue;
      }

      try {
        await this.addEntry(entry);
        created.push(entry);
        console.log(`✅ 追加: ${entry.title}`);
      } catch (error: any) {
        // エラーの詳細を表示
        if (error.message) {
          console.error(`⚠️  エントリ追加エラー（スキップ）: ${entry.title}`);
          console.error(`   エラー詳細: ${error.message}`);
        } else {
          console.error(`⚠️  エントリ追加エラー（スキップ）: ${entry.title} - ${error}`);
        }
      }
    }

    return created;
  }
}

