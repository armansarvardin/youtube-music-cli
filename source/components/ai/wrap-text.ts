// Word-wrap plain text to a column width, for the chat transcript. Widths are
// measured in terminal cells, so wide characters wrap where they should.
import stringWidth from "string-width";

/** Split one over-long word into pieces that each fit the width. */
function breakWord(word: string, width: number): string[] {
  const pieces: string[] = [];
  let piece = "";
  for (const char of word) {
    if (piece !== "" && stringWidth(piece + char) > width) {
      pieces.push(piece);
      piece = char;
    } else {
      piece += char;
    }
  }
  if (piece !== "") {
    pieces.push(piece);
  }
  return pieces;
}

/**
 * Lines of `text` no wider than `width` cells. Line breaks in the text are
 * kept (an empty line stays an empty line); runs of spaces collapse to one.
 */
export function wrapText(text: string, width: number): string[] {
  const limit = Math.max(1, Math.floor(width));
  const lines: string[] = [];

  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const pieces =
        stringWidth(word) > limit ? breakWord(word, limit) : [word];
      for (const piece of pieces) {
        const candidate = line === "" ? piece : `${line} ${piece}`;
        if (stringWidth(candidate) > limit) {
          lines.push(line);
          line = piece;
        } else {
          line = candidate;
        }
      }
    }
    lines.push(line);
  }

  return lines;
}
