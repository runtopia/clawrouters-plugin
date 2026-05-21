# ClawRouters Provider for OpenClaw / OneClaw

This extension adds ClawRouters-native auto-routed providers:

- `clawrouters/auto` → chat via OpenAI-compatible `/chat/completions`
- `clawrouters-image/auto` → `POST /images/generations`
- `clawrouters-video/auto` → `POST /videos/generations`

ClawRouters chooses the concrete backend model server-side, so OneClaw only needs `auto` for chat, image, and video.

## Configuration

Only one `apiKey` is needed. The plugin reads it from `models.providers.clawrouters`:

```json
{
  "models": {
    "providers": {
      "clawrouters": {
        "baseUrl": "https://www.clawrouters.com/api/v1",
        "apiKey": { "source": "env", "provider": "default", "id": "CLAWROUTERS_API_KEY" },
        "api": "openai-completions",
        "models": [
          { "id": "auto", "name": "auto", "input": ["text", "image"],
              "cost": { "input": 0, "output": 0, "cacheRead": 0, "cacheWrite": 0 } }
        ]
      }
    }
  },
  "agents": {
    "defaults": {
      "model": "clawrouters/auto",
      "imageGenerationModel": { "primary": "clawrouters-image/auto" },
      "videoGenerationModel": { "primary": "clawrouters-video/auto", "timeoutMs": 600000 },
      "mediaGenerationAutoProviderFallback": false
    }
  },
  "plugins": {
    "entries": {
      "clawrouters": { "enabled": true }
    }
  }
}
```

`baseUrl` defaults to `https://www.clawrouters.com/api/v1` if omitted in the plugin config. Set the key in the environment:

```bash
export CLAWROUTERS_API_KEY="***"
```

## Verify

```text
image_generate action=list  # should show clawrouters-image configured: yes
video_generate action=list  # should show clawrouters-video configured: yes
```
