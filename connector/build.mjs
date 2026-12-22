// Packs the connector into the one file the host runs: web/api/mcp.mjs.
// It pulls in src/connector/core.ts and, through it, the phone app's own
// training rules, so run this again whenever those rules change.
import { build } from "esbuild";

const result = await build({
  entryPoints: [new URL("./server/mcp.ts", import.meta.url).pathname],
  outfile: new URL("./web/api/mcp.mjs", import.meta.url).pathname,
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  // Some packaged code still asks for Node's built-ins the old way.
  banner: { js: 'import { createRequire as __createRequire } from "node:module";\nconst require = __createRequire(import.meta.url);' },
  legalComments: "none",
  metafile: true,
  logLevel: "warning",
});
const [file, { bytes }] = Object.entries(result.metafile.outputs)[0];
console.log(`${file}: ${(bytes / 1024).toFixed(0)} KB`);
