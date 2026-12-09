// Verifies that every UI label quoted in the manual as **«Label»** exists in the dashboard sources.
//   DASHBOARD_REPO_PATH      path of the ponteguai-dashboard checkout (default: ..\ponteguai-dashboard)
//   LABELS_REQUIRE_SOURCE=1  fail instead of skipping when the dashboard repository cannot be found
// The sibling repository is read-only and absent in CI: without it the check is skipped with a clear message.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkManualLabels, resolveDashboardRepo } from './lib/labels.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dashboardRoot = resolveDashboardRepo(process.env, root);
const result = checkManualLabels({ manualDir: path.join(root, 'content', 'manual'), dashboardRoot });

if (result.skipped) {
  const message = `docs:check-labels skipped: ${path.join(dashboardRoot, 'src')} not found (set DASHBOARD_REPO_PATH). ${result.total} labels were not checked.`;
  if (process.env.LABELS_REQUIRE_SOURCE === '1') {
    console.error(message);
    process.exit(1);
  }
  console.log(message);
  process.exit(0);
}

if (result.missing.length > 0) {
  console.error(`docs:check-labels failed: ${result.missing.length} of ${result.total} labels are not in the dashboard sources (${dashboardRoot}):`);
  for (const { file, line, label } of result.missing) console.error(`  - content/manual/${file}:${line}  «${label}»`);
  console.error('Fix the label in the manual (or the convention **«...»** if it is not a literal UI text).');
  process.exit(1);
}
console.log(`docs:check-labels OK: ${result.total} labels found in ${dashboardRoot}`);
