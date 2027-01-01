import { parseBreakdown, parseCategories, parsePoints } from "../../shared/scoreboard";

function normalizeScore(input: string) {
  return input
    .trim()
    .replace(/[０-９－．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replaceAll("−", "-");
}

// 各入力と合計を100倍した整数で扱い、保存するときだけ点数に戻す。
export function calculateScore(total: number | null, input: string) {
  const value = normalizeScore(input);
  const points = parsePoints(value);
  const base = total ?? 0;
  function inRange(n: number) {
    return Math.abs(n) < 100_000_000_000_000 ? n : null;
  }
  return {
    add: points === null ? null : inRange(base + points),
    subtract: points === null ? null : inRange(base - points),
    // 直接入力で保存できるのは未集計時だけ。集計中の入力を黙って捨てない。
    save: value === "" ? total : total === null ? points : null,
    invalid: value !== "" && points === null,
  };
}

export function categoryLines(input: string) {
  return parseCategories(input.trim().split("\n"));
}

export function calculateBreakdown(values: string[], count: number) {
  const breakdown = values.map(normalizeScore);
  const invalid = breakdown.map((value) => value !== "" && parsePoints(value) === null);
  const total = parseBreakdown(breakdown, count)?.points ?? null;
  const overflow = total === null && !invalid.includes(true) && !breakdown.includes("");
  return { breakdown, total, invalid, overflow };
}
