import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { resolveProviderAuthProfileApiKey } from "openclaw/plugin-sdk/provider-auth";

const VIDEO_PROVIDER_ID = "clawrouters-video";
const IMAGE_PROVIDER_ID = "clawrouters-image";
const MODEL_PROVIDER_ID = "clawrouters";
const DEFAULT_BASE_URL = "https://www.clawrouters.com/api/v1";
const DEFAULT_MODEL = "auto";
const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;
const DEFAULT_POLL_INTERVAL_MS = 2500;
const DEFAULT_MAX_POLL_ATTEMPTS = 1200;
const VIDEO_SUBMIT_PATHS = ["/videos/generations", "/videos"];
const SUPPORTED_SECONDS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const VIDEO_SUPPORTED_SIZES = ["720x1280", "1280x720", "1024x1792", "1792x1024", "1024x1024", "1104x832", "832x1104", "1648x1248", "1248x1648"];
const IMAGE_SUPPORTED_SIZES = ["1024x1024", "1024x1536", "1536x1024", "1024x1792", "1792x1024", "2048x2048", "2048x1152", "3840x2160", "2160x3840"];

function cleanString(value) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function resolveEnvBaseUrl(env = process.env) {
  const raw = cleanString(env.CLAWROUTERS_API_BASE_URL) || cleanString(env.CLAWROUTERS_BASE_URL);
  if (!raw) return undefined;
  const clean = raw.replace(/\/+$/u, "");
  return clean.endsWith("/api/v1") ? clean : `${clean}/api/v1`;
}

function pluginEntry(cfg, id) {
  return cfg?.plugins?.entries?.[id] ?? {};
}

function pluginConfig(cfg, id) {
  return pluginEntry(cfg, id).config ?? {};
}

function providerConfig(cfg, id) {
  return cfg?.models?.providers?.[id] ?? {};
}

function resolveProviderConfigId(cfg, pluginId) {
  return cleanString(pluginConfig(cfg, pluginId).providerConfigId) || MODEL_PROVIDER_ID;
}

function resolveBaseUrl(cfg, pluginId) {
  const pcfg = pluginConfig(cfg, pluginId);
  const source = providerConfig(cfg, resolveProviderConfigId(cfg, pluginId));
  return (cleanString(pcfg.baseUrl) || cleanString(source.baseUrl) || resolveEnvBaseUrl() || DEFAULT_BASE_URL).replace(/\/+$/u, "");
}

function resolveApiKey(cfg, pluginId) {
  const pcfg = pluginConfig(cfg, pluginId);
  const source = providerConfig(cfg, resolveProviderConfigId(cfg, pluginId));
  return cleanString(pcfg.apiKey)
    || cleanString(source.apiKey)
    || cleanString(process.env.CLAWROUTERS_API_KEY)
    || cleanString(process.env.OPENAI_API_KEY);
}

function hasApiKeyConfig(cfg, pluginId) {
  const pcfg = pluginConfig(cfg, pluginId);
  const source = providerConfig(cfg, resolveProviderConfigId(cfg, pluginId));
  return Boolean(pcfg.apiKey || source.apiKey || process.env.CLAWROUTERS_API_KEY || process.env.OPENAI_API_KEY);
}

async function resolveApiKeyForRequest(req, pluginId) {
  return cleanString(pluginConfig(req.cfg, pluginId).apiKey)
    || await resolveProviderAuthProfileApiKey({ provider: resolveProviderConfigId(req.cfg, pluginId), cfg: req.cfg, agentDir: req.agentDir })
    || await resolveProviderAuthProfileApiKey({ provider: MODEL_PROVIDER_ID, cfg: req.cfg, agentDir: req.agentDir })
    || resolveApiKey(req.cfg, pluginId);
}

function resolveTimeoutMs(req, pluginId, fallback = DEFAULT_TIMEOUT_MS) {
  const configured = Number(pluginConfig(req.cfg, pluginId).timeoutMs);
  if (Number.isFinite(req.timeoutMs) && req.timeoutMs > 0) return req.timeoutMs;
  if (Number.isFinite(configured) && configured > 0) return configured;
  return fallback;
}

function resolvePollIntervalMs(cfg) {
  const configured = Number(pluginConfig(cfg, VIDEO_PROVIDER_ID).pollIntervalMs);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_POLL_INTERVAL_MS;
}

function resolveMaxPollAttempts(cfg) {
  const configured = Number(pluginConfig(cfg, VIDEO_PROVIDER_ID).maxPollAttempts);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_MAX_POLL_ATTEMPTS;
}

function resolveDurationSeconds(durationSeconds) {
  if (typeof durationSeconds !== "number" || !Number.isFinite(durationSeconds)) return undefined;
  const rounded = Math.max(SUPPORTED_SECONDS[0], Math.min(SUPPORTED_SECONDS.at(-1), Math.round(durationSeconds)));
  return String(SUPPORTED_SECONDS.reduce((best, current) => Math.abs(current - rounded) < Math.abs(best - rounded) ? current : best));
}

function resolveVideoSize(req) {
  const explicitSize = cleanString(req.size);
  if (explicitSize && VIDEO_SUPPORTED_SIZES.includes(explicitSize)) return explicitSize;
  switch (cleanString(req.aspectRatio)) {
    case "9:16": return "720x1280";
    case "16:9": return "1280x720";
    case "1:1": return "1024x1024";
    case "4:3": return "1104x832";
    case "3:4": return "832x1104";
    case "4:7": return "1024x1792";
    case "7:4": return "1792x1024";
    default: break;
  }
  if (req.resolution === "1080P") return "1792x1024";
  return undefined;
}

function resolveVideoResolution(req) {
  const resolution = cleanString(req.resolution);
  if (!resolution) return undefined;
  const normalized = resolution.toLowerCase();
  if (normalized === "720p") return "720p";
  if (normalized === "1080p") return "1080p";
  return undefined;
}

function resolveImageSize(req) {
  const explicitSize = cleanString(req.size);
  if (explicitSize && IMAGE_SUPPORTED_SIZES.includes(explicitSize)) return explicitSize;
  switch (cleanString(req.aspectRatio)) {
    case "1:1": return "1024x1024";
    case "9:16": return "1024x1792";
    case "16:9": return "1792x1024";
    case "3:4": return "1024x1536";
    case "4:3": return "1536x1024";
    default: return undefined;
  }
}

function withTimeout(timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`request timed out after ${timeoutMs}ms`)), timeoutMs);
  return { signal: controller.signal, done: () => clearTimeout(timer) };
}

class HttpJsonError extends Error {
  constructor(message, status, payload) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

async function fetchJson(url, options, timeoutMs, label) {
  const timeout = withTimeout(timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: timeout.signal });
    const text = await res.text();
    let json = null;
    if (text) {
      try { json = JSON.parse(text); } catch { json = { raw: text }; }
    }
    if (!res.ok) {
      const msg = json?.error?.message || json?.message || text || `${res.status} ${res.statusText}`;
      throw new HttpJsonError(`${label} failed: ${msg}`, res.status, json);
    }
    return json ?? {};
  } finally {
    timeout.done();
  }
}

async function fetchBuffer(url, options, timeoutMs, label) {
  const timeout = withTimeout(timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: timeout.signal });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`${label} failed: ${text || `${res.status} ${res.statusText}`}`);
    }
    const mimeType = cleanString(res.headers.get("content-type")) || "application/octet-stream";
    const buffer = Buffer.from(await res.arrayBuffer());
    return { buffer, mimeType };
  } finally {
    timeout.done();
  }
}

function imageExtensionForMimeType(mimeType) {
  const normalized = String(mimeType || "").toLowerCase();
  if (normalized.includes("jpeg") || normalized.includes("jpg")) return "jpg";
  if (normalized.includes("webp")) return "webp";
  if (normalized.includes("svg")) return "svg";
  return "png";
}

function dataUrlToImage(dataUrl, index, prefix = "clawrouters-image") {
  const match = String(dataUrl).match(/^data:(image\/[^;,]+)(?:;[^,]*)?;base64,(.+)$/is);
  if (!match) return undefined;
  const mimeType = cleanString(match[1]) || "image/png";
  const buffer = Buffer.from(match[2], "base64");
  return { buffer, mimeType, fileName: `${prefix}-${index + 1}.${imageExtensionForMimeType(mimeType)}` };
}

async function entryToImage(entry, index, headers, timeoutMs) {
  const b64 = cleanString(entry?.b64_json) || cleanString(entry?.image_base64) || cleanString(entry?.base64);
  const mimeType = cleanString(entry?.mime_type) || "image/png";
  if (b64) {
    return {
      buffer: Buffer.from(b64, "base64"),
      mimeType,
      fileName: `clawrouters-image-${index + 1}.${imageExtensionForMimeType(mimeType)}`,
      ...(cleanString(entry?.revised_prompt) ? { revisedPrompt: cleanString(entry.revised_prompt) } : {})
    };
  }
  const url = cleanString(entry?.url) || cleanString(entry?.image_url);
  if (url?.startsWith("data:")) return dataUrlToImage(url, index);
  if (url) {
    const downloaded = await fetchBuffer(url, { method: "GET", headers: { Accept: "image/*,*/*" } }, timeoutMs, "ClawRouters image download");
    return { ...downloaded, mimeType: downloaded.mimeType || mimeType, fileName: `clawrouters-image-${index + 1}.${imageExtensionForMimeType(downloaded.mimeType || mimeType)}` };
  }
  return undefined;
}

function extractImageEntries(payload) {
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.images)) return payload.images;
  if (payload?.data && typeof payload.data === "object") return [payload.data];
  return [];
}

function extractVideoId(payload) {
  return cleanString(payload?.id) || cleanString(payload?.video_id) || cleanString(payload?.task_id) || cleanString(payload?.data?.id);
}

function extractVideoUrl(payload) {
  return cleanString(payload?.url)
    || cleanString(payload?.video_url)
    || cleanString(payload?.result_url)
    || cleanString(payload?.resultUrl)
    || cleanString(payload?.output?.url)
    || cleanString(payload?.output?.video_url)
    || cleanString(payload?.output?.result_url)
    || cleanString(payload?.output?.resultUrl)
    || cleanString(payload?.data?.url)
    || cleanString(payload?.data?.video_url)
    || cleanString(payload?.data?.result_url)
    || cleanString(payload?.data?.resultUrl)
    || cleanString(payload?.data?.[0]?.url)
    || cleanString(payload?.data?.[0]?.video_url)
    || cleanString(payload?.data?.[0]?.result_url)
    || cleanString(payload?.data?.[0]?.resultUrl);
}

function statusOf(payload) {
  return cleanString(payload?.status) || cleanString(payload?.state) || cleanString(payload?.data?.status) || cleanString(payload?.data?.state);
}

function errorOf(payload) {
  return cleanString(payload?.error?.message) || cleanString(payload?.error) || cleanString(payload?.message) || cleanString(payload?.data?.error?.message);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollUntilComplete({ baseUrl, videoId, headers, timeoutMs, pollIntervalMs, maxPollAttempts }) {
  const started = Date.now();
  for (let attempt = 1; attempt <= maxPollAttempts; attempt += 1) {
    const remaining = timeoutMs - (Date.now() - started);
    if (remaining <= 0) throw new Error(`ClawRouters video task ${videoId} timed out after ${timeoutMs}ms`);
    const payload = await fetchJson(`${baseUrl}/videos/${encodeURIComponent(videoId)}`, { method: "GET", headers }, Math.min(remaining, 60_000), "ClawRouters video status request");
    const status = statusOf(payload);
    if (["completed", "complete", "succeeded", "success", "done"].includes(String(status).toLowerCase())) return payload;
    if (["failed", "failure", "cancelled", "canceled", "error"].includes(String(status).toLowerCase())) {
      throw new Error(errorOf(payload) || `ClawRouters video task ${videoId} failed with status ${status}`);
    }
    const url = extractVideoUrl(payload);
    if (url) return payload;
    await sleep(Math.min(pollIntervalMs, Math.max(0, remaining)));
  }
  throw new Error(`ClawRouters video task ${videoId} did not finish after ${maxPollAttempts} poll attempts`);
}

async function downloadVideo({ baseUrl, videoId, payload, headers, timeoutMs }) {
  const directUrl = extractVideoUrl(payload);
  const url = directUrl || `${baseUrl}/videos/${encodeURIComponent(videoId)}/content?variant=video`;
  const downloadHeaders = directUrl
    ? { Accept: "video/*,application/octet-stream,*/*" }
    : { Authorization: headers.Authorization, Accept: "video/*,application/octet-stream,*/*" };
  const asset = await fetchBuffer(url, { method: "GET", headers: downloadHeaders }, timeoutMs, "ClawRouters video download");
  const mimeType = asset.mimeType || "video/mp4";
  return {
    ...asset,
    mimeType,
    fileName: `clawrouters-video-1.${mimeType.includes("webm") ? "webm" : "mp4"}`
  };
}

function buildImageProvider() {
  return {
    id: IMAGE_PROVIDER_ID,
    aliases: ["clawrouters"],
    label: "ClawRouters Image",
    defaultModel: DEFAULT_MODEL,
    models: [DEFAULT_MODEL],
    isConfigured: ({ cfg }) => hasApiKeyConfig(cfg, IMAGE_PROVIDER_ID) || hasApiKeyConfig(cfg, VIDEO_PROVIDER_ID),
    capabilities: {
      generate: {
        maxCount: 4,
        supportsSize: true,
        supportsAspectRatio: true,
        supportsResolution: false
      },
      edit: {
        enabled: true,
        maxCount: 4,
        maxInputImages: 5,
        supportsSize: true,
        supportsAspectRatio: true,
        supportsResolution: false
      },
      geometry: {
        sizes: IMAGE_SUPPORTED_SIZES,
        aspectRatios: ["1:1", "3:4", "4:3", "9:16", "16:9"]
      },
      output: {
        formats: ["png", "jpeg", "webp"]
      }
    },
    async generateImage(req) {
      const apiKey = await resolveApiKeyForRequest(req, IMAGE_PROVIDER_ID) || await resolveApiKeyForRequest(req, VIDEO_PROVIDER_ID);
      if (!apiKey) throw new Error("ClawRouters API key missing. Set CLAWROUTERS_API_KEY or models.providers.clawrouters.apiKey.");
      const baseUrl = resolveBaseUrl(req.cfg, IMAGE_PROVIDER_ID);
      const timeoutMs = resolveTimeoutMs(req, IMAGE_PROVIDER_ID, 10 * 60 * 1000);
      const model = cleanString(req.model) || cleanString(pluginConfig(req.cfg, IMAGE_PROVIDER_ID).defaultModel) || DEFAULT_MODEL;
      const count = Math.max(1, Math.min(Number(req.count) || 1, 4));
      const headers = {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      };
      const inputImages = req.inputImages ?? [];
      const body = {
        model,
        prompt: req.prompt,
        n: count,
        ...resolveImageSize(req) ? { size: resolveImageSize(req) } : {},
        ...cleanString(req.outputFormat) ? { response_format: cleanString(req.outputFormat) } : {},
        ...inputImages.length > 0 ? { images: inputImages.map((image) => ({ image_url: `data:${image.mimeType || "image/png"};base64,${image.buffer.toString("base64")}` })) } : {}
      };
      const payload = await fetchJson(`${baseUrl}/images/generations`, { method: "POST", headers, body: JSON.stringify(body) }, timeoutMs, "ClawRouters image generation");
      const images = (await Promise.all(extractImageEntries(payload).map((entry, index) => entryToImage(entry, index, headers, Math.min(timeoutMs, 300_000))))).filter(Boolean);
      if (images.length === 0) throw new Error("ClawRouters image generation response contained no images");
      return { images, model: payload?.model || model, metadata: { provider: IMAGE_PROVIDER_ID } };
    }
  };
}

function buildVideoProvider() {
  return {
    id: VIDEO_PROVIDER_ID,
    aliases: ["clawrouters"],
    label: "ClawRouters Video",
    defaultModel: DEFAULT_MODEL,
    models: [DEFAULT_MODEL],
    isConfigured: ({ cfg }) => hasApiKeyConfig(cfg, VIDEO_PROVIDER_ID),
    capabilities: {
      generate: {
        maxVideos: 1,
        maxDurationSeconds: 15,
        supportedDurationSeconds: SUPPORTED_SECONDS,
        supportsSize: true,
        sizes: VIDEO_SUPPORTED_SIZES,
        supportsAspectRatio: true,
        aspectRatios: ["9:16", "16:9", "1:1", "4:3", "3:4", "4:7", "7:4"],
        supportsResolution: true,
        resolutions: ["720P", "1080P"],
        supportsAudio: true,
        supportsWatermark: true
      }
    },
    async generateVideo(req) {
      const apiKey = await resolveApiKeyForRequest(req, VIDEO_PROVIDER_ID);
      if (!apiKey) throw new Error("ClawRouters API key missing. Set CLAWROUTERS_API_KEY or models.providers.clawrouters.apiKey.");
      const baseUrl = resolveBaseUrl(req.cfg, VIDEO_PROVIDER_ID);
      const timeoutMs = resolveTimeoutMs(req, VIDEO_PROVIDER_ID);
      const model = cleanString(req.model) || cleanString(pluginConfig(req.cfg, VIDEO_PROVIDER_ID).defaultModel) || DEFAULT_MODEL;
      const headers = {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      };
      const body = {
        prompt: req.prompt,
        model,
        ...resolveDurationSeconds(req.durationSeconds) ? { seconds: resolveDurationSeconds(req.durationSeconds) } : {},
        ...resolveVideoSize(req) ? { size: resolveVideoSize(req) } : {},
        ...resolveVideoResolution(req) ? { resolution: resolveVideoResolution(req) } : {},
        ...typeof req.audio === "boolean" ? { audio: req.audio } : {},
        ...typeof req.audio === "boolean" ? { sound: req.audio } : {},
        ...typeof req.watermark === "boolean" ? { watermark: req.watermark } : {},
        ...req.providerOptions && typeof req.providerOptions === "object" ? req.providerOptions : {}
      };
      let submit;
      let lastSubmitError;
      for (const path of VIDEO_SUBMIT_PATHS) {
        try {
          submit = await fetchJson(`${baseUrl}${path}`, { method: "POST", headers, body: JSON.stringify(body) }, Math.min(timeoutMs, 120_000), "ClawRouters video generation");
          break;
        } catch (error) {
          lastSubmitError = error;
          if (!(error instanceof HttpJsonError) || ![404, 405].includes(error.status)) throw error;
        }
      }
      if (!submit) throw lastSubmitError || new Error("ClawRouters video generation failed");
      const videoId = extractVideoId(submit);
      if (!videoId) {
        const url = extractVideoUrl(submit);
        if (url) {
          const downloaded = await downloadVideo({ baseUrl, videoId: "direct", payload: submit, headers, timeoutMs });
          return { videos: [downloaded], model: submit.model || model, metadata: { directUrl: true } };
        }
        throw new Error("ClawRouters video generation response missing video id");
      }
      const completed = await pollUntilComplete({
        baseUrl,
        videoId,
        headers,
        timeoutMs,
        pollIntervalMs: resolvePollIntervalMs(req.cfg),
        maxPollAttempts: resolveMaxPollAttempts(req.cfg)
      });
      const downloaded = await downloadVideo({ baseUrl, videoId, payload: completed, headers, timeoutMs: Math.min(timeoutMs, 300_000) });
      return {
        videos: [downloaded],
        model: completed?.model || submit?.model || model,
        metadata: { videoId, status: statusOf(completed), provider: VIDEO_PROVIDER_ID }
      };
    }
  };
}

export default definePluginEntry({
  id: "clawrouters",
  name: "ClawRouters Providers",
  description: "ClawRouters auto-routed providers for chat, image generation, and video generation.",
  register(api) {
    api.registerImageGenerationProvider(buildImageProvider());
    api.registerVideoGenerationProvider(buildVideoProvider());
  }
});
