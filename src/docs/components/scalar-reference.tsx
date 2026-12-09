"use client";

import { ApiReferenceReact } from "@scalar/api-reference-react";
import "@scalar/api-reference-react/style.css";

export default function ScalarReference({ specUrl, serverUrl, dark }: { specUrl: string; serverUrl: string; dark: boolean }) {
  return (
    <ApiReferenceReact
      configuration={{
        url: specUrl,
        servers: [{ url: serverUrl, description: "API base URL (configure NEXT_PUBLIC_API_BASE_URL)" }],
        layout: "modern",
        // The site has its own header, search and theme switch
        hideDarkModeToggle: true,
        forceDarkModeState: dark ? "dark" : "light",
        hideClientButton: true,
        showOperationId: true,
        // Nothing is loaded from third parties: no fonts CDN, no analytics
        withDefaultFonts: false,
        telemetry: false,
        // No Scalar toolbar / "deploy on Scalar" dialogs (they show on localhost by default)
        showDeveloperTools: "never",
        // No hosted AI chat or MCP promotion: this is documentation, and nothing should leave the page
        agent: { disabled: true },
        mcp: { disabled: true },
      }}
    />
  );
}
