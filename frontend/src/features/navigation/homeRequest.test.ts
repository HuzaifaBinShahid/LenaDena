import { describe, expect, it } from "vitest";
import { homeRequest, requestedTab } from "./homeRequest";

describe("returning to Home", () => {
  it("asks for the tab it was given", () => {
    expect(requestedTab(homeRequest("reviews", 1).params)?.tab).toBe("reviews");
  });

  it("treats a second request for the same tab as a new one", () => {
    const first = requestedTab(homeRequest("plan", 1).params);
    const second = requestedTab(homeRequest("plan", 2).params);
    expect(first?.key).not.toBe(second?.key);
  });

  it("gives a plain link one stable key, so it does not keep re-selecting its tab", () => {
    expect(requestedTab({ tab: "activity" })).toEqual(requestedTab({ tab: "activity" }));
  });

  it("ignores a missing or unknown tab", () => {
    expect(requestedTab({})).toBeNull();
    expect(requestedTab({ tab: "settings", at: "1" })).toBeNull();
  });
});
