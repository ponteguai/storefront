import { describe, expect, it } from "vitest";
import { plainHeading } from "../lib/content";

describe("plainHeading", () => {
  it("keeps the text of links and drops code marks and tags", () => {
    expect(plainHeading("The [guide](./x) of `code` and <b>tags</b> ")).toBe("The guide of code and tags");
  });

  it("leaves no tag behind when tags are nested in each other", () => {
    expect(plainHeading("a <<b>script>alert(1)<</b>/script> b")).not.toContain("<script");
    expect(plainHeading("<<b>b>x")).not.toContain("<");
  });

  it("keeps a lone less-than sign that is not a tag", () => {
    expect(plainHeading("Latency < 200 ms")).toBe("Latency < 200 ms");
  });
});
