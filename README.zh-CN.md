# ClawRouters Provider（OpenClaw / OneClaw 插件）

本插件为 OpenClaw / OneClaw 添加 ClawRouters 原生的自动路由 Provider：

- `clawrouters/auto` → 通过 OpenAI 兼容接口 `/chat/completions` 进行对话
- `clawrouters-image/auto` → `POST /images/generations` 图像生成
- `clawrouters-video/auto` → `POST /videos/generations` 视频生成

ClawRouters 在服务端自动选择后端模型，OneClaw 只需使用 `auto` 即可完成对话、图像、视频三类任务。

## 配置

只需一个 `apiKey`，插件从 `models.providers.clawrouters` 读取：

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

若插件配置中省略 `baseUrl`，默认使用 `https://www.clawrouters.com/api/v1`。通过环境变量设置 API Key：

```bash
export CLAWROUTERS_API_KEY="***"
```

## 验证

```text
image_generate action=list  # 应显示 clawrouters-image configured: yes
video_generate action=list  # 应显示 clawrouters-video configured: yes
```

## 支持的规格

### 图像

| 类型 | 支持值 |
|------|--------|
| 尺寸 | `1024x1024`、`1024x1536`、`1536x1024`、`1024x1792`、`1792x1024`、`2048x2048`、`2048x1152`、`3840x2160`、`2160x3840` |
| 宽高比 | `1:1`、`3:4`、`4:3`、`9:16`、`16:9` |
| 最大数量 | 4 张（生成/编辑） |

### 视频

| 类型 | 支持值 |
|------|--------|
| 时长（秒） | `4`、`8`、`12` |
| 尺寸 | `720x1280`、`1280x720`、`1024x1792`、`1792x1024` |
| 宽高比 | `9:16`、`16:9`、`4:7`、`7:4` |
| 分辨率 | `720P`、`1080P` |
