// The lights on the screen of the large machine: one is one proof, all of them together are a block. Used by the page and by the server.

/** So many lights make a block. */
export const ROWS = 30;
/** Where light `i` is on the screen, in pixels of the drawing. A light is 2 wide and 2 high, all of them take up WIDE x HIGH. */
export const place = (i) => [i % 6 * 3 + (i % 6 > 2 ? 1 : 0), Math.floor(i / 6) * 3], WIDE = 18, HIGH = 14;
