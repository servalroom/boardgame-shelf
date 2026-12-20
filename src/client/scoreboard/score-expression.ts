import { parsePoints } from "../../shared/scoreboard";

// 各項を100倍した整数で計算し、APIに送る最終得点だけを文字列に戻す。
export function scoreTotal(expression: string): string | null {
  const normalized = expression
    .trim()
    .replace(/[０-９＋－．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replaceAll("−", "-");
  const terms = normalized.split(/([+-])/);
  let sum = 0;
  for (let i = 0; i < terms.length; i += 2) {
    if (i === 0 && terms[0] === "" && terms.length > 1) continue;
    const points = parsePoints(terms[i].trim());
    if (points === null) return null;
    sum += terms[i - 1] === "-" ? -points : points;
    if (!Number.isSafeInteger(sum)) return null;
  }
  const result = String(sum / 100);
  return parsePoints(result) === null ? null : result;
}
