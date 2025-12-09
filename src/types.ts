/**
 * Cursor Changelog エントリの型定義
 */
export interface CursorChangelogEntry {
  slug: string;
  title: string;
  version: string | null;
  publishedAt: Date;
  summary: string;
  highlights: string[];
  url: string;
}

/**
 * 同期オプション
 */
export interface SyncOptions {
  pages?: number;
  maxEntries?: number;
  dryRun?: boolean;
}

