import { parsePoints } from "../../shared/scoreboard";

// 各入力と合計を100倍した整数で扱い、保存するときだけ点数に戻す。
export function calculateScore(total: number | null, input: string) {
  const value = input
    .trim()
    .replace(/[０-９－．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replaceAll("−", "-");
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
