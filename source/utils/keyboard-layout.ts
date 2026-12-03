// Shortcuts are bound to Latin letters, but the terminal sends whatever the
// active keyboard layout produces: with a Russian layout the "c" key arrives
// as "с" and no binding matches. Map those letters back to the key they sit
// on, so shortcuts work whichever layout is active.

const LATIN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const CYRILLIC = "йцукенгшщзхъфывапролджэячсмитьбюё";
const LATIN_SHIFTED = 'QWERTYUIOP{}ASDFGHJKL:"ZXCVBNM<>~';
const CYRILLIC_SHIFTED = "ЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮЁ";

const TO_LATIN = new Map<string, string>();
for (const [from, to] of [
  [CYRILLIC, LATIN],
  [CYRILLIC_SHIFTED, LATIN_SHIFTED],
] as const) {
  [...from].forEach((letter, index) => {
    TO_LATIN.set(letter, to[index]!);
  });
}

/**
 * The Latin character on the same physical key as a Cyrillic letter typed on
 * the standard Russian layout; any other input is returned unchanged.
 */
export function toLatinKey(input: string): string {
  return TO_LATIN.get(input) ?? input;
}
