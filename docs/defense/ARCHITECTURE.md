# How Qolym works

```mermaid
flowchart LR
  B["Browser · camera, text, audio"] -->|"HTTP /api/*"| N["Next.js · 3000"]
  N -->|"/v1/*"| A["NestJS · 4000"]
  A -->|"session, role, consent, history"| D[("PostgreSQL · 2345")]
  A -->|"readiness check, one-time ticket"| M["Python ML · 8765"]
  B -->|"JPEG after consent · /ml-stream"| N
  N <-->|"WebSocket /stream"| M
  M -->|"confirmed sign, text, hand landmarks"| N
  N -->|"recognition result"| B
  F["Pretrained models and local media bundle"] --> M
```

The camera starts after the user grants browser permission. When the user gives separate consent to send frames, NestJS requests a one-time ticket that lasts 30 seconds. The browser sends the ticket over WebSocket. Next.js forwards the frames to Python, which processes them in memory. The user can correct the result. Turning on history and saving a message are separate actions. Video uploads for model training are disabled.

**Supported languages.** The Russian Sign Language (RSL) model recognizes 95 words and phrases and 33 fingerspelled letters. The interface language, output language (kk/ru), and sign language are independent settings. Camera recognition uses the RSL model. The app recognizes individual signs and letters. Automatic translation of sign sequences into unrestricted sentences is outside the current scope.

**Demo environment.** The translator in the browser connects to the local Python service for recognition. Text output works without the private audio and video bundle. The camera requires localhost or HTTPS and permission to access the device. Users can type messages when the ML service is off. Running the model in a Web Worker is part of the research plan.

**Choose RSL for the demo.** The `/models/manifest` endpoint reports the availability of the same service for both sign languages. Selecting KRSL still returns a ticket for the RSL model. The KRSL status reflects service availability. A dedicated KRSL model and recognition quality for that option remain unverified.

[Browser client and WebSocket](../../apps/web/src/components/live-signs.tsx) · [Proxy](../../apps/web/next.config.ts) · [API](../../apps/api/src/catalog.ts) · [Python service](../../apps/ml/server.py) · [ER diagram](../DATABASE_SCHEMA.md)
