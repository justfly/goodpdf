# goodpdf 部署說明

## 服務位置

- 公開 URL: https://pj.highersisland.com/goodpdf
- Container: `goodpdf`
- 內部 Port: 3010 → 3000

## 部署架構

```
Internet → Caddy (pj.highersisland.com) → goodpdf container (port 3010)
```

## 首次部署（在 n8n-server 上執行）

```bash
# 1. clone repo 到 server
mkdir -p /home/ubuntu/goodpdf-docker
cd /home/ubuntu
git clone https://github.com/justclaw/goodpdf goodpdf

# 2. 建立 .env
cat > /home/ubuntu/goodpdf-docker/.env << ENV
GEMINI_API_KEY=your_key_here
NODE_ENV=production
TZ=Asia/Taipei
ENV

# 3. 複製 docker-compose.yml
cp /home/ubuntu/goodpdf/docker-compose.yml /home/ubuntu/goodpdf-docker/

# 4. 啟動
cd /home/ubuntu/goodpdf-docker
docker compose up -d

# 5. 確認健康
docker ps | grep goodpdf
curl -sf http://localhost:3010/api/health
```

## Caddyfile 設定（追加到 /home/ubuntu/n8n-docker/Caddyfile）

```caddy
pj.highersisland.com {
  # ... 現有設定 ...

  handle_path /goodpdf/* {
    reverse_proxy goodpdf:3000
  }
}
```

注意：`goodpdf` container 必須在同一個 Docker network (`n8n-docker_default`)。

## GitHub Actions Secrets（需在 repo 設定）

| Secret | 說明 |
|--------|------|
| `DEPLOY_SSH_KEY` | 部署用 SSH 私鑰 |
| `DEPLOY_HOST` | Server IP (52.192.112.11) |
| `DEPLOY_USER` | ubuntu |
| `GEMINI_API_KEY` | Gemini API 金鑰 |
| `SLACK_BOT_TOKEN` | Slack bot token（錯誤通知用） |

## 更新部署

Push 到 `main` 分支即自動觸發 GitHub Actions 部署。

## Temp 檔案清理

由 `goodpdf-cleanup` container 每 30 分鐘自動清理 `/app/tmp/uploads`。
