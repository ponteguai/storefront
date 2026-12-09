import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkManualLabels, extractLabels, findMissingLabels, readDashboardSources, resolveDashboardRepo } from "../../../scripts/docs/lib/labels.mjs";

const root = path.resolve(import.meta.dirname, "..", "..", "..");
let work: string;

const write = (relative: string, text: string) => {
  const file = path.join(work, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

beforeEach(() => {
  work = fs.mkdtempSync(path.join(import.meta.dirname, ".work-"));
});
afterEach(() => fs.rmSync(work, { recursive: true, force: true }));

describe("extractLabels", () => {
  it("finds **«Label»** with line numbers, several per line, and ignores other bold text", () => {
    const text = ["Clique em **«Salvar alterações»** e depois **«Voltar»**.", "Texto **normal** e «sem negrito».", "", "| **«Início»** | x |"].join("\n");
    expect(extractLabels(text)).toEqual([
      { label: "Salvar alterações", line: 1 },
      { label: "Voltar", line: 1 },
      { label: "Início", line: 4 },
    ]);
  });

  it("trims spaces and does not span lines", () => {
    expect(extractLabels("**« Criar loja »**")).toEqual([{ label: "Criar loja", line: 1 }]);
    expect(extractLabels("**«uma\nquebra»**")).toEqual([]);
  });
});

describe("findMissingLabels", () => {
  const source = [
    'toast.success("Pedido criado.");',
    "<Button>",
    "  Marcar como pago",
    "</Button>",
    '<FormField label="Nome da loja" />',
    "<p>Clique em “Verificar agora” para conferir.</p>",
    "<Button>Salvar alterações</Button>",
  ].join("\n");

  it("accepts labels written as JSX text (even wrapped over lines), quoted strings and curly-quoted text", () => {
    expect(findMissingLabels(["Marcar como pago", "Nome da loja", "Verificar agora", "Salvar alterações"], source)).toEqual([]);
  });

  it("reports labels that are not in the sources", () => {
    expect(findMissingLabels(["Botão inventado", "Nome da loja"], source)).toEqual(["Botão inventado"]);
  });

  it("does not accept a label that only appears inside a longer text", () => {
    expect(findMissingLabels(["Salvar"], source)).toEqual(["Salvar"]);
    expect(findMissingLabels(["Pedido"], source)).toEqual(["Pedido"]);
  });

  it("de-duplicates the result", () => {
    expect(findMissingLabels(["X Y", "X Y"], source)).toEqual(["X Y"]);
  });
});

describe("readDashboardSources", () => {
  it("returns null without a src folder and skips tests and node_modules", () => {
    expect(readDashboardSources(work)).toBeNull();
    write("dash/src/app/page.tsx", 'export const a = "Visível";');
    write("dash/src/app/page.test.tsx", 'export const b = "SóNoTeste";');
    write("dash/src/test/helper.ts", 'export const c = "SóNaPastaTest";');
    write("dash/node_modules/x/src/y.ts", 'export const d = "SóNoModules";');
    const text = readDashboardSources(path.join(work, "dash"))!;
    expect(text).toContain("Visível");
    expect(text).not.toContain("SóNoTeste");
    expect(text).not.toContain("SóNaPastaTest");
    expect(text).not.toContain("SóNoModules");
  });
});

describe("resolveDashboardRepo", () => {
  it("defaults to the sibling ponteguai-dashboard folder and honors DASHBOARD_REPO_PATH", () => {
    expect(resolveDashboardRepo({}, root)).toBe(path.resolve(root, "..", "ponteguai-dashboard"));
    expect(resolveDashboardRepo({ DASHBOARD_REPO_PATH: work }, root)).toBe(work);
  });
});

describe("checkManualLabels", () => {
  it("is skipped (not failed) when the dashboard repository is absent", () => {
    write("manual/a.mdx", "Clique em **«Criar loja»**.");
    expect(checkManualLabels({ manualDir: path.join(work, "manual"), dashboardRoot: path.join(work, "nope") })).toEqual({ skipped: true, total: 1, missing: [] });
  });

  it("reports the file, line and label of each missing one", () => {
    write("manual/a.mdx", "Linha 1\nClique em **«Criar loja»** e **«Botão inventado»**.");
    write("dash/src/app/x.tsx", "<Button>Criar loja</Button>");
    const result = checkManualLabels({ manualDir: path.join(work, "manual"), dashboardRoot: path.join(work, "dash") });
    expect(result.skipped).toBe(false);
    expect(result.total).toBe(2);
    expect(result.missing).toEqual([{ file: "a.mdx", line: 2, label: "Botão inventado" }]);
  });
});

describe("pnpm docs:check-labels (CLI)", () => {
  const run = (env: Record<string, string>) =>
    spawnSync(process.execPath, [path.join(root, "scripts", "docs", "check-labels.mjs")], { env: { ...process.env, ...env }, encoding: "utf8" });

  it("skips with a clear message and exit 0 when the dashboard is not there", () => {
    const result = run({ DASHBOARD_REPO_PATH: path.join(work, "nowhere") });
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/docs:check-labels skipped[\s\S]*DASHBOARD_REPO_PATH/);
  });

  it("fails when the dashboard is required but absent", () => {
    expect(run({ DASHBOARD_REPO_PATH: path.join(work, "nowhere"), LABELS_REQUIRE_SOURCE: "1" }).status).toBe(1);
  });

  it("fails and lists the labels that the dashboard does not contain", () => {
    write("dash/src/app/x.tsx", "<Button>Nada a ver</Button>");
    const result = run({ DASHBOARD_REPO_PATH: path.join(work, "dash") });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/docs:check-labels failed[\s\S]*content\/manual\//);
  });
});
