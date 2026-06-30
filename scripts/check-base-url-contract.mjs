import assert from "node:assert/strict";
import fs from "node:fs";

const source = fs.readFileSync(new URL("../index.js", import.meta.url), "utf8");
const manifest = JSON.parse(fs.readFileSync(new URL("../openclaw.plugin.json", import.meta.url), "utf8"));

assert.match(source, /CLAWROUTERS_API_BASE_URL/u, "plugin should read CLAWROUTERS_API_BASE_URL as a runtime fallback");
assert.match(source, /CLAWROUTERS_BASE_URL/u, "plugin should read CLAWROUTERS_BASE_URL as a runtime fallback");
assert.match(source, /function resolveEnvBaseUrl/u, "plugin should normalize runtime env base URL in one helper");
assert.match(
  manifest.configSchema.properties.baseUrl.description,
  /CLAWROUTERS_API_BASE_URL/u,
  "manifest baseUrl description should document env fallback",
);

console.log("base URL contract checks passed");
