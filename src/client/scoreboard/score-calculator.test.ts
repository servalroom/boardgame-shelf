import { expect, it } from "vitest";
import { calculateBreakdown, calculateScore, categoryLines } from "./score-calculator";

it("applies each operator to the number just entered", () => {
  const ten = calculateScore(null, "10").add;
  expect(ten).toBe(1000);
  const five = calculateScore(ten, "5");
  expect(five.save).toBeNull();
  expect(five.add).toBe(1500);
  const total = calculateScore(five.add, "2").subtract;
  expect(total).toBe(1300);
  expect(calculateScore(total, "").save).toBe(1300);
});
it("distinguishes blank, zero, negative and fractional scores", () => {
  expect(calculateScore(null, "").save).toBeNull();
  expect(calculateScore(null, "0").save).toBe(0);
  expect(calculateScore(null, "−５．２５").save).toBe(-525);
  expect(calculateScore(null, "5").subtract).toBe(-500);
  expect(calculateScore(10, "0.2").add).toBe(30);
  expect(calculateScore(20, "0.2").subtract).toBe(0);
  expect(calculateScore(0, "").save).toBe(0);
});
it("rejects expressions, invalid inputs and totals beyond the score limits", () => {
  for (const value of ["10+5-2", "1e2", "1.001", "-", "1000000000000"]) {
    expect(calculateScore(null, value)).toEqual({ add: null, subtract: null, save: null, invalid: true });
  }
  expect(calculateScore(99999999999999, "0.01").add).toBeNull();
  expect(calculateScore(-99999999999999, "0.01").subtract).toBeNull();
});

it("keeps the reveal order, trims names, and rejects missing or repeated categories", () => {
  expect(categoryLines(" 航路 \n 港 \n減点\n")).toEqual(["航路", "港", "減点"]);
  for (const text of [
    "港",
    "港\n  \n航路",
    "港\n 港 ",
    `港\n${"a".repeat(25)}`,
    Array.from({ length: 9 }, (_, i) => i).join("\n"),
  ]) {
    expect(categoryLines(text)).toBeNull();
  }
});

it("sums all categories in hundredths without treating blank as zero", () => {
  expect(calculateBreakdown(["１．２５", " 0 ", "−０．０５"], 3)).toEqual({
    breakdown: ["1.25", "0", "-0.05"],
    total: 120,
    invalid: [false, false, false],
    overflow: false,
  });
  expect(calculateBreakdown(["0", "0"], 2).total).toBe(0);
  expect(calculateBreakdown(["1", ""], 2).total).toBeNull();
  expect(calculateBreakdown(["1", "0.001"], 2).invalid).toEqual([false, true]);
  expect(calculateBreakdown(["999999999999.99", "0.01"], 2).overflow).toBe(true);
});
