// Rockstar 的 joaat 雜湊（label 一律轉小寫後計算）
export function joaat(s) {
  let h = 0;
  for (const ch of Buffer.from(s.toLowerCase(), 'utf8')) {
    h = (h + ch) >>> 0; h = (h + (h << 10)) >>> 0; h = (h ^ (h >>> 6)) >>> 0;
  }
  h = (h + (h << 3)) >>> 0; h = (h ^ (h >>> 11)) >>> 0; h = (h + (h << 15)) >>> 0;
  return h.toString(16).padStart(8, '0');
}
