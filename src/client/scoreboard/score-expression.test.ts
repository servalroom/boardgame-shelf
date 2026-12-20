import { expect, it } from "vitest";
import { scoreTotal } from "./score-expression";

it("adds and subtracts score components in hundredths", () => {
  expect(scoreTotal("0")).toBe("0");
  expect(scoreTotal("-5.25")).toBe("-5.25");
  expect(scoreTotal("10 + 5 - 2")).toBe("13");
  expect(scoreTotal("−２．５＋１－３")).toBe("-4.5");
  expect(scoreTotal("0.1+0.2-0.30")).toBe("0");
  expect(scoreTotal("999999999999.98+0.01")).toBe("999999999999.99");
});
it("rejects incomplete expressions, unsupported operators and invalid precision or range", () => {
  for (const text of [
    "",
    "-",
    "1+",
    "1 2",
    "1--3",
    "1+-2",
    "4*2",
    "1.001+2",
    "1e2",
    "999999999999.99+0.01",
    "-999999999999-1",
  ]) {
    expect(scoreTotal(text)).toBeNull();
  }
});
