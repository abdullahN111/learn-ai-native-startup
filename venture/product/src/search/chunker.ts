/**
 * Step 32: Line-Preserving Markdown Passage Chunker.
 *
 * Splits Markdown documents (shop policies, accountant past rulings, and admitted KSoR rules)
 * into concise, individually-citable passages while preserving exact 1-indexed file line numbers
 * (`startLine`..`endLine`) and nearest heading. Skips YAML frontmatter (`--- ... ---`) cleanly.
 */

import type { DocumentChunk } from './types.js';

export function splitDocumentIntoPassages(markdown: string): DocumentChunk[] {
  const rawLines = markdown.replace(/\r\n/g, '\n').split('\n');
  const chunks: DocumentChunk[] = [];

  let lineIdx = 0;

  // Skip YAML frontmatter if present at line 1, preserving exact file line indices
  if (rawLines[0]?.trim() === '---') {
    lineIdx = 1;
    while (lineIdx < rawLines.length && rawLines[lineIdx]?.trim() !== '---') {
      lineIdx += 1;
    }
    if (lineIdx < rawLines.length && rawLines[lineIdx]?.trim() === '---') {
      lineIdx += 1;
    }
  }

  let currentHeading = '';
  let bufferLines: string[] = [];
  let bufferStartLine = 0;
  let bufferEndLine = 0;

  const flushBuffer = (): void => {
    const joined = bufferLines.join('\n').trim();
    if (joined.length >= 20) {
      // Skip metadata-only header lines like "**Synthetic Shop ID:** ..." or "**Effective Date:** ..."
      const isMetadataOnly =
        /^\*\*(Synthetic Shop ID|Effective Date):\*\*/i.test(joined) &&
        bufferLines.length <= 2;
      const isFootnoteBlock = /^\[\^[^\]]+\]:/.test(joined);
      if (!isMetadataOnly && !isFootnoteBlock) {
        chunks.push({
          chunkIndex: chunks.length,
          startLine: bufferStartLine,
          endLine: bufferEndLine,
          heading: currentHeading,
          text: joined,
        });
      }
    }
    bufferLines = [];
    bufferStartLine = 0;
    bufferEndLine = 0;
  };

  for (; lineIdx < rawLines.length; lineIdx++) {
    const lineNumber = lineIdx + 1; // 1-indexed
    const raw = rawLines[lineIdx] ?? '';
    const trimmed = raw.trim();

    // Blank line ends current paragraph buffer
    if (trimmed.length === 0) {
      flushBuffer();
      continue;
    }

    // Markdown heading updates section context and starts fresh passage
    const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch?.[1]) {
      flushBuffer();
      currentHeading = headingMatch[1].trim();
      continue;
    }

    // Skip standalone footnote definition lines (`[^id]: ...`)
    if (/^\[\^[^\]]+\]:/.test(trimmed)) {
      flushBuffer();
      continue;
    }

    // Top-level bullet (`- ...` or `* ...`) becomes its own sharp, individually-citable passage
    if (/^[-*]\s+/.test(trimmed)) {
      flushBuffer();
      chunks.push({
        chunkIndex: chunks.length,
        startLine: lineNumber,
        endLine: lineNumber,
        heading: currentHeading,
        text: trimmed.replace(/^[-*]\s+/, ''),
      });
      continue;
    }

    // Regular paragraph or numbered list lines accumulate until blank line / next heading
    if (bufferLines.length === 0) {
      bufferStartLine = lineNumber;
    }
    bufferEndLine = lineNumber;
    bufferLines.push(trimmed);
  }

  flushBuffer();

  return chunks;
}
