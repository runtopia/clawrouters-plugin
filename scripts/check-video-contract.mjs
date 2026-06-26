import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const source = fs.readFileSync(path.resolve("index.js"), "utf8");

assert.match(source, /result_url/u, "extractVideoUrl must recognize result_url");
assert.match(source, /resultUrl/u, "extractVideoUrl must recognize resultUrl");
assert.match(source, /maxDurationSeconds:\s*15/u, "video provider must advertise 15s max duration");
assert.match(source, /SUPPORTED_SECONDS\s*=\s*\[3,\s*4,\s*5,\s*6,\s*7,\s*8,\s*9,\s*10,\s*11,\s*12,\s*13,\s*14,\s*15\]/u, "duration list must include current video provider 3-15s range");
assert.match(source, /"1:1",\s*"4:3",\s*"3:4"/u, "video provider must advertise 1:1, 4:3, and 3:4");
assert.match(source, /function resolveVideoResolution/u, "video provider must normalize OpenClaw resolution values");
assert.match(source, /\{\s*resolution:\s*resolveVideoResolution\(req\)\s*\}/u, "video provider must send normalized resolution to ClawRouters");
assert.match(source, /\{\s*sound:\s*req\.audio\s*\}/u, "video provider must map OpenClaw audio to Kling sound");

const downloadVideoMatch = source.match(/async function downloadVideo[\s\S]*?function buildImageProvider/u);
assert.ok(downloadVideoMatch, "downloadVideo function not found");
assert.doesNotMatch(
  downloadVideoMatch[0],
  /headers:\s*directUrl\s*\?\s*\{[^}]*Accept[^}]*\}\s*:\s*headers/u,
  "downloadVideo must not reuse JSON API headers for /content downloads"
);
assert.match(
  downloadVideoMatch[0],
  /Authorization:\s*headers\.Authorization/u,
  "downloadVideo fallback should keep only Authorization plus download Accept"
);
assert.match(
  downloadVideoMatch[0],
  /Accept:\s*"video\/\*,application\/octet-stream,\*\/\*"/u,
  "downloadVideo should request video bytes explicitly"
);

console.log("video contract checks passed");
