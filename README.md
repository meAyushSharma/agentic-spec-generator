# UI Context Extractor Backend

Base URL: `/api/v1`

## Routes

### `GET /health`
Simple liveness check.

**Input**
- No body

**Output (200)**
```json
{
  "status": "ok"
}
```

### `POST /api/v1/extract`
Create a UI extraction job.

**Input (JSON body)**
```json
{
  "url": "https://example.com",
  "viewport": {
    "width": 1440,
    "height": 900
  },
  "responsive": true
}
```

**Output (202)**
```json
{
  "jobId": "string",
  "status": "queued"
}
```

**Output (400)**
```json
{
  "error": "Invalid request body",
  "issues": [
    {
      "code": "invalid_type",
      "expected": "string",
      "received": "undefined",
      "path": ["url"],
      "message": "Required"
    }
  ]
}
```

### `GET /api/v1/extract/:jobId`
Fetch job result by id.

**Input**
- Path param: `jobId`

**Output (200)**
```json
{
  "status": "queued | processing | completed | failed",
  "result": { "...": "UI spec JSON if completed" },
  "error": "string if failed"
}
```

**Output (404)**
```json
{
  "error": "Job not found"
}
```
