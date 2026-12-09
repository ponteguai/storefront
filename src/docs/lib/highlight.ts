import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { bundledLanguages } from "shiki/langs";
import { bundledThemes } from "shiki/themes";

export const shikiOptions = {
  themes: { light: "github-light", dark: "github-dark" },
  defaultColor: false,
  fallbackLanguage: "text",
} as const;

/** Only the languages the docs use, with the JavaScript regex engine: far cheaper than loading every grammar and WASM per build worker. */
const LANGUAGES = ["json", "bash", "ts", "tsx", "html", "http", "powershell", "yaml", "dockerfile", "nginx"] as const;

let highlighter: Promise<HighlighterCore> | undefined;

export function getHighlighter(): Promise<HighlighterCore> {
  highlighter ??= createHighlighterCore({
    themes: [bundledThemes["github-light"], bundledThemes["github-dark"]],
    langs: LANGUAGES.map((language) => bundledLanguages[language]),
    engine: createJavaScriptRegexEngine(),
  });
  return highlighter;
}

/** Highlights a standalone snippet with the same dual light/dark themes as the MDX fences. */
export async function highlight(code: string, lang: string): Promise<string> {
  return (await getHighlighter()).codeToHtml(code, { lang, themes: shikiOptions.themes, defaultColor: shikiOptions.defaultColor });
}
