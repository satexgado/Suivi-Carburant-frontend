import { HelpChapter } from '../../config/help-chapters';

export interface HelpChapterContent {
  chapter: HelpChapter;
  /** Raw markdown — kept around for search, since it's already fetched. */
  markdown: string;
  /** parseSimpleMarkdown(markdown) output, ready for [innerHTML]. */
  html: string;
}

export interface HelpSearchResult {
  chapter: HelpChapter;
  excerpt: string;
}
