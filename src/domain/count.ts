// CJK, Hangul, kana, fullwidth forms and emoji take two character slots on Google Ads.
const DOUBLE_WIDTH = /[\u1100-\u115F\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7A3\uF900-\uFAFF\uFF00-\uFF60\uFFE0-\uFFE6]|\p{Emoji_Presentation}/u;

/** Counts characters as a reader sees them; `.length` would count one emoji as two or more. */
export function countCharacters(value: string, { doubleWidth = false } = {}): number {
  let total = 0;
  for (const { segment } of new Intl.Segmenter().segment(value.normalize("NFC"))) {
    total += doubleWidth && DOUBLE_WIDTH.test(segment) ? 2 : 1;
  }
  return total;
}
