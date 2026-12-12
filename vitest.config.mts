import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    clearMocks: true,
    // Several suites import the proxy / Next modules dynamically after resetModules; under coverage on a busy machine
    // the first import can exceed the 5 s default. The documentation suites compile MDX and highlight every page
    testTimeout: 60_000,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      reportsDirectory: "./coverage",
      // Logic and components. Next.js route files (src/app) are framework glue, exercised by `next build`.
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**", "src/app/**", "src/instrumentation*.ts", "src/**/*.d.ts", "src/docs/components/**", "src/docs/tests/**"],
      // Measured on 2026-12-05: statements 70.13, branches 65.18, functions 60.37, lines 70.37. Thresholds sit about
      // 5 points below, so CI fails on a real regression but not on noise. Raise them when coverage grows.
      thresholds: {
        statements: 65,
        branches: 60,
        functions: 55,
        lines: 65,
      },
    },
  },
});
