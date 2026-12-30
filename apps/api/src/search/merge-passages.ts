import type { SearchResult } from './chunks.repository.js';

/** A found chunk with the range of its section that should be shown around it. */
export interface PassageRange extends Omit<SearchResult, 'content'> {
  sectionId: number;
  start: number;
  end: number;
  sectionContent: string;
}

/**
 * Cuts the ranges out of their sections. Ranges that overlap become one passage, so that no text is
 * repeated. It takes the place of the better match; the input is ordered best first.
 */
export function mergePassages(ranges: PassageRange[]): SearchResult[] {
  const merged: PassageRange[] = [];
  for (const range of ranges) {
    const current = { ...range };
    let place = merged.length;
    // A range can close the gap between two earlier ones, so all of them are checked.
    for (let i = merged.length - 1; i >= 0; i--) {
      const other = merged[i];
      if (!other || other.sectionId !== current.sectionId) continue;
      if (other.start > current.end || other.end < current.start) continue;
      current.start = Math.min(current.start, other.start);
      current.end = Math.max(current.end, other.end);
      current.chunkId = other.chunkId;
      merged.splice(i, 1);
      place = i;
    }
    merged.splice(place, 0, current);
  }
  return merged.map(({ chunkId, title, collection, label, sectionContent, start, end }) => ({
    chunkId,
    title,
    collection,
    label,
    content: sectionContent.slice(start, end),
  }));
}
