# Conversify Client

Next.js 15 frontend for Conversify — real-time chat with audio/video calls.

See the [root README](../README.md) for full setup and API documentation.

## Quick start

```bash
cp env.example .env.local
npm install
npm run dev
```

The app expects the backend at `http://localhost:2025` by default. Override it
with `NEXT_PUBLIC_API_URL` in `.env.local`.

```bash
npm run build   # production build
npm start       # serve the production build
npm run lint    # lint
```
