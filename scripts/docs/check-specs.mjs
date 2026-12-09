// Run with `pnpm docs:check-specs`: fails with an actionable message when a spec copy is missing, invalid, hand-edited or
// older than the API repository's file (when that repository is reachable).
//   API_REPO_PATH           path of the ponteguai-api checkout (default: ..\ponteguai-api)
//   SPECS_REQUIRE_SOURCE=1  also fail when the API repository cannot be found (use it when you always have it)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkSpecs, resolveApiRepo } from './lib/specs.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { errors, warnings } = checkSpecs({
  apiRepo: resolveApiRepo(process.env, root),
  contentDir: path.join(root, 'content'),
  requireSource: process.env.SPECS_REQUIRE_SOURCE === '1',
});

for (const warning of warnings) console.warn(`warning: ${warning}`);
if (errors.length > 0) {
  console.error('OpenAPI spec check failed:');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log('OpenAPI specs: OK');
