# goodpdf API 規格文件

> 版本：v1.0  
> 最後更新：2026-03-28  
> 作者：BigA

---

## 概覽

goodpdf 後端 API 負責接收 PDF 上傳、觸發 AI 優化工作（repair / redesign）、回傳進度與提供下載。

Base URL：`https://pj.highersisland.com/goodpdf/api`

---

## Endpoints

### 1. POST /api/pdf/upload

上傳 PDF 檔案，建立任務記錄。

**Request**
```
Content-Type: multipart/form-data
  - file: PDF 檔案（必填，max 50MB）
```

**Response 200**
```json
{
  "success": true,
  "jobId": "uuid-v4",
  "originalName": "report.pdf",
  "pageCount": 10,
  "fileSizeBytes": 2048000,
  "uploadedAt": "2026-03-28T09:00:00.000Z"
}
```

**Errors**: 400 非PDF | 413 超50MB | 500 儲存失敗

---

### 2. POST /api/pdf/optimize

觸發 AI 優化工作（非同步）。

**Request**
```json
{
  "jobId": "uuid-v4",
  "mode": "repair" | "redesign",
  "style": "minimal" | "fresh" | "cute" | "cartoon" | "business"
}
```
> style 僅在 mode=redesign 時有效。

**Response 202**
```json
{
  "success": true,
  "jobId": "uuid-v4",
  "status": "pending",
  "estimatedSeconds": 60,
  "statusUrl": "/api/pdf/status/uuid-v4"
}
```

**Errors**: 400 jobId不存在/mode無效 | 409 重複觸發 | 500 佇列錯誤

---

### 3. GET /api/pdf/status/:jobId

查詢進度。

**Response 200**
```json
{
  "jobId": "uuid-v4",
  "status": "processing",
  "mode": "repair",
  "style": null,
  "progress": 45,
  "currentPage": 5,
  "totalPages": 10,
  "startedAt": "2026-03-28T09:01:00Z",
  "completedAt": null,
  "errorMessage": null
}
```

status 值: pending | processing | completed | failed

---

### 4. GET /api/pdf/download/:jobId

下載優化後 PDF（24 小時有效）。

**Response 200**
```
Content-Type: application/pdf
Content-Disposition: attachment; filename="optimized_report_20260328.pdf"
```

**Errors**: 404 不存在 | 409 未完成 | 410 連結已過期

---

## 狀態機

```
pending → processing → completed
                    ↘ failed
```

