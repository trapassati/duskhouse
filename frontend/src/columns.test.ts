import { describe, expect, it } from "vitest";
import { runsOf, spread } from "./columns";

describe("the columns of a room", () => {
  it("keeps the reading order and the tallest column as short as it can be", () => {
    expect(spread([200, 250, 94], 3)).toEqual([[0], [1], [2]]);
    expect(spread([200, 250, 94], 2)).toEqual([[0], [1, 2]]);
    expect(spread([70, 180, 330, 300, 250], 3)).toEqual([[0, 1], [2], [3, 4]]);
  });

  it("leaves no column empty", () => {
    expect(spread([300, 10, 10], 3)).toEqual([[0], [1], [2]]);
    expect(spread([70], 3)).toEqual([[0]]);
    expect(spread([], 3)).toEqual([]);
  });

  it("splits a list in runs", () => {
    expect(runsOf([1, 2, 3, 4, 5], 2)).toEqual([[1, 2, 3], [4, 5]]);
    expect(runsOf([1], 1)).toEqual([[1]]);
    expect(runsOf([], 3)).toEqual([]);
  });
});
