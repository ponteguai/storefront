import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

let query = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query) }));

import { SearchInput } from "./search-input";

const render = () => renderToStaticMarkup(<SearchInput id="q" />);

describe("SearchInput", () => {
  beforeEach(() => {
    query = "";
  });

  it("is empty when nothing was searched", () => {
    expect(render()).toContain('value=""');
  });

  it("shows the searched text from the URL", () => {
    query = "q=t%C3%AAnis+azul&pagina=2";
    expect(render()).toContain('value="tênis azul"');
  });

  it("escapes markup in the query", () => {
    query = 'q="><script>alert(1)</script>';
    const html = render();
    expect(html).not.toContain("<script>");
    expect(html).toContain("&quot;&gt;&lt;script&gt;");
  });
});
