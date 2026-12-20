import { expect, it } from "vitest";
import { calculateScore } from "./score-calculator";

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
