/**
 * Cursor 公式 Changelog ページから最新エントリを取得するユーティリティ
 */

import { CursorChangelogEntry } from "./types";

const BASE_URL = "https://cursor.com";
const CHANGELOG_PATH = "/changelog";

/**
 * Cursor Changelog をスクレイピングして構造化データとして返す
 */
export class CursorChangelogFetcher {
  private baseUrl: string;
  private timeout: number;

  constructor(baseUrl: string = BASE_URL, timeout: number = 30000) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.timeout = timeout;
  }

  /**
   * 指定ページ数分のエントリを取得する
   */
  async fetchEntries(options: {
    pages?: number;
    maxEntries?: number;
  } = {}): Promise<CursorChangelogEntry[]> {
    const { pages = 1, maxEntries } = options;
    const entries: CursorChangelogEntry[] = [];
    const seenSlugs = new Set<string>();

    for (let page = 1; page <= pages; page++) {
      const pageEntries = await this.fetchPage(page);
      if (pageEntries.length === 0) break;

      for (const entry of pageEntries) {
        if (seenSlugs.has(entry.slug)) continue;

        seenSlugs.add(entry.slug);
        entries.push(entry);

        if (maxEntries && entries.length >= maxEntries) {
          return entries;
        }
      }
    }

    return entries;
  }

  private async fetchPage(page: number): Promise<CursorChangelogEntry[]> {
    const path = page === 1 ? CHANGELOG_PATH : `${CHANGELOG_PATH}/page/${page}`;
    const url = `${this.baseUrl}${path}`;

    console.log(`📡 Fetching: ${url}`);

    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "cursor-changelog-sync/1.0 (+https://www.cursor.sh)",
          Accept: "text/html,application/xhtml+xml",
        },
        signal: AbortSignal.timeout(this.timeout),
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
      }

      const html = await response.text();
      console.log(`📄 HTML length: ${html.length} bytes`);
      
      // デバッグ: HTMLをファイルに保存（最初のarticleのみ）
      if (process.env.DEBUG_HTML === "true") {
        const fs = require("fs");
        const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
        if (articleMatch) {
          fs.writeFileSync("debug_article.html", articleMatch[0]);
          console.log("💾 Saved first article to debug_article.html");
        }
      }
      
      const entries = this.parseHtml(html);
      console.log(`📝 Parsed ${entries.length} entries from page ${page}`);
      
      return entries;
    } catch (error) {
      console.error(`❌ Error fetching page ${page}:`, error);
      throw error;
    }
  }

  private parseHtml(html: string): CursorChangelogEntry[] {
    const entries: CursorChangelogEntry[] = [];

    // <div class="grid-cursor..."> タグを抽出（実際のHTML構造に合わせて）
    // 各エントリは <div class="grid-cursor で始まる
    const gridCursorPattern = /<div[^>]*class="[^"]*grid-cursor[^"]*"[^>]*>/gi;
    const matches: Array<{ start: number; end?: number }> = [];
    let match;
    
    // すべてのgrid-cursor divの開始位置を見つける
    while ((match = gridCursorPattern.exec(html)) !== null) {
      matches.push({ start: match.index });
    }
    
    // 各エントリの範囲を決定（次のgrid-cursorまで、または終了まで）
    for (let i = 0; i < matches.length; i++) {
      const start = matches[i].start;
      const end = i < matches.length - 1 ? matches[i + 1].start : html.length;
      
      // divの開始タグから終了タグまでを探す（簡易版：次のgrid-cursorまで）
      const entryHtml = html.substring(start, end);
      
      // 不要な要素を早期にスキップ（警告を出さない）
      if (this.isNonChangelogEntry(entryHtml)) {
        continue;
      }
      
      const entry = this.parseArticle(entryHtml);
      if (entry) {
        entries.push(entry);
      } else {
        // 実際のchangelogエントリのパースに失敗した場合の警告
        console.log(`⚠️  Failed to parse entry ${i + 1}`);
      }
    }

    console.log(`🔍 Found ${matches.length} changelog entries, parsed ${entries.length} entries`);
    return entries;
  }

  /**
   * 不要な要素（ヘッダー、フッター、ページネーションなど）かどうかを判定
   */
  private isNonChangelogEntry(html: string): boolean {
    // ページネーション
    if (html.includes('card--pagination') || html.includes('pagination')) {
      return true;
    }
    // フッター
    if (html.includes('<footer') || html.includes('footer-link')) {
      return true;
    }
    // ページタイトル（h1がない場合）
    if (html.includes('Changelog<!-- -->') && !html.includes('<h1')) {
      return true;
    }
    // changelogエントリのURLパターンがない場合
    if (!html.match(/\/changelog\/[\d-]+/)) {
      return true;
    }
    return false;
  }

  private parseArticle(articleHtml: string): CursorChangelogEntry | null {
    // 実際のHTML構造: <header><h1><a href="/changelog/2-1">タイトル</a></h1></header>
    // h1タグ内のaタグを探す
    
    let title = "";
    let relativeUrl = "";
    
    // header内のh1タグを探す
    const headerMatch = articleHtml.match(/<header[^>]*>([\s\S]*?)<\/header>/i);
    if (headerMatch) {
      const headerHtml = headerMatch[1];
      // h1タグを探す
      const h1Match = headerHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      if (h1Match) {
        const h1Html = h1Match[1];
        // h1内のaタグを探す
        const linkMatch = h1Html.match(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
        if (linkMatch) {
          relativeUrl = linkMatch[1];
          title = this.decodeHtmlEntities(this.stripHtmlTags(linkMatch[2]).trim());
        }
      }
    }
    
    // header/h1が見つからない場合、直接h1を探す
    if (!title || !relativeUrl) {
      const h1Match = articleHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
      if (h1Match) {
        const h1Html = h1Match[1];
        const linkMatch = h1Html.match(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
        if (linkMatch) {
          relativeUrl = linkMatch[1];
          title = this.decodeHtmlEntities(this.stripHtmlTags(linkMatch[2]).trim());
        }
      }
    }
    
    // changelogエントリのURLは /changelog/数字-数字 の形式である必要がある
    if (relativeUrl && !/^\/changelog\/[\d-]+/.test(relativeUrl)) {
      return null;
    }
    
    if (!title || !relativeUrl) {
      console.log(`  ⚠️  Failed to extract title or URL. Title: ${title}, URL: ${relativeUrl}`);
      console.log(`  📋 Entry HTML (first 1000 chars): ${articleHtml.substring(0, 1000)}`);
      return null;
    }

    const slug = relativeUrl.replace(/\/$/, "").split("/").pop() || "";

    const articleUrl = relativeUrl.startsWith("http")
      ? relativeUrl
      : `${this.baseUrl}${relativeUrl}`;

    // 日時を抽出
    const timeMatch = articleHtml.match(/<time[^>]*datetime="([^"]*)"[^>]*>/i);
    if (!timeMatch) {
      console.log(`  ⚠️  No <time> tag found for entry: ${title}`);
      return null;
    }

    const publishedAt = this.parseDateTime(timeMatch[1]);
    if (!publishedAt) {
      console.log(`  ⚠️  Failed to parse datetime: ${timeMatch[1]}`);
      return null;
    }

    // バージョンを抽出（最初のaタグ内のspan.labelから）
    const versionMatch = articleHtml.match(/<a[^>]*href="[^"]*"[^>]*>\s*<span[^>]*class="[^"]*label[^"]*"[^>]*>([^<]*)<\/span>/i);
    const version = versionMatch ? versionMatch[1].trim() : null;

    // コンテンツを抽出（.proseクラス内から）
    const proseMatch = articleHtml.match(/<div[^>]*class="[^"]*prose[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const contentHtml = proseMatch ? proseMatch[1] : articleHtml;
    const { summary, highlights } = this.extractContent(contentHtml);

    return {
      slug,
      title,
      version,
      publishedAt,
      summary,
      highlights,
      url: articleUrl,
    };
  }

  private parseDateTime(value: string): Date | null {
    try {
      const normalized = value.replace("Z", "+00:00");
      return new Date(normalized);
    } catch {
      return null;
    }
  }

  private extractContent(html: string): { summary: string; highlights: string[] } {
    // 段落を抽出
    const paragraphs: string[] = [];
    const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
    let match;
    while ((match = pRegex.exec(html)) !== null) {
      const text = this.stripHtmlTags(match[1]).trim();
      if (text) paragraphs.push(text);
    }

    const summary = paragraphs.slice(0, 2).join("\n\n");

    // リストアイテムを抽出
    const highlights: string[] = [];
    const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
    while ((match = liRegex.exec(html)) !== null && highlights.length < 10) {
      const text = this.stripHtmlTags(match[1]).trim();
      if (text) highlights.push(text);
    }

    return { summary, highlights };
  }

  private stripHtmlTags(html: string): string {
    return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  }

  private decodeHtmlEntities(text: string): string {
    return text
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, " ");
  }
}

