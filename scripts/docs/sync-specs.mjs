// Copies openapi/public.json and openapi/dashboard.json from the API repository into content/openapi/.
//   API_REPO_PATH   path of the ponteguai-api checkout (default: ..\ponteguai-api)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SpecError, resolveApiRepo, syncSpecs } from './lib/specs.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const apiRepo = resolveApiRepo(process.env, root);

try {
  const specs = syncSpecs({ apiRepo, contentDir: path.join(root, 'content') });
  console.log(`Synced OpenAPI specs from ${apiRepo}`);
  for (const [name, info] of Object.entries(specs)) {
    console.log(`  ${name}: v${info.version}, ${info.operations} operations, sha256 ${info.sha256.slice(0, 12)}`);
  }
} catch (error) {
  if (error instanceof SpecError) {
    console.error(`docs:sync-specs failed\n${error.message}`);
    process.exit(1);
  }
  throw error;
}
