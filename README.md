# Conversify

Conversify is a real-time chat application with audio and video calls.

- **Backend:** Node.js + Express + MongoDB (Mongoose) + Socket.IO + WebRTC signaling
- **Frontend:** Next.js 15 (App Router) + React 19 + Tailwind CSS + Socket.IO client

## Features

- Email/password registration and JWT login
- Live one-to-one messaging with conversation history
- Online/offline presence and typing indicators
- WebRTC audio and video calls with mute/camera controls
- Incoming call screen that opens automatically from any view
- Responsive layout for phones, tablets, and laptops
- Searchable contact list, avatars, loading/error/empty states
- Mobile back navigation and safe-area support
- Graceful server handling of dropped browser connections

## Project structure

```
.
├── server.ts                 # Express + Socket.IO entry point
├── config/env.ts             # Environment configuration
├── db-config/db.config.ts    # MongoDB connection
├── middleware/verifyjwt.ts   # JWT auth middleware
├── user/                     # User model, controller, routes
├── message/                  # Message model, controller, routes
├── all-routes.ts             # API router
├── package.json              # Node backend scripts and dependencies
├── tsconfig.json             # TypeScript build config
└── conversify-client/        # Next.js frontend
```

## Prerequisites

- Node.js 20+
- MongoDB running locally (or a MongoDB connection string)

## Setup

Install the backend and frontend dependencies:

```bash
npm install
npm --prefix conversify-client install
```

Create local environment files:

```bash
cp .env.example .env
cp conversify-client/env.example conversify-client/.env.local
```

Edit `.env` if your MongoDB instance or ports differ. The defaults work with a
local MongoDB on `mongodb://127.0.0.1:27017/conversify`.

## Run the app

Start both the API and the Next.js client together:

```bash
npm run dev
```

Open `http://localhost:3000`.

Or run them separately:

```bash
npm run dev:api   # http://localhost:2025
npm run dev:web   # http://localhost:3000
```

Register two accounts (use two browser windows or one normal + one private
window) and start chatting or calling.

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Set to `production` to restrict CORS to configured origins |
| `PORT` | `2025` | HTTP/Socket.IO port |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/conversify` | MongoDB connection string |
| `JWT_SECRET` | dev fallback | **Set this in production** |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CLIENT_ORIGINS` | `http://localhost:3000,...` | Comma-separated allowed origins |

The frontend uses `NEXT_PUBLIC_API_URL` from
`conversify-client/.env.local` (default `http://localhost:2025`).

## Production build

```bash
npm run build          # compile the Node backend to dist/
npm run build:web      # build the Next.js client
npm start              # run the compiled API (dist/server.js)
npm run start:web      # serve the Next.js client
```

## Testing from a phone on the same Wi-Fi

1. Find your computer's LAN IP (for example `192.168.1.20`).
2. Set `NEXT_PUBLIC_API_URL=http://192.168.1.20:2025` in
   `conversify-client/.env.local`.
3. Start Next.js on all interfaces: `npm run dev:web:lan`.
4. Open `http://192.168.1.20:3000` on the phone.

The backend allows local-network origins in development. In production set
`CLIENT_ORIGINS` explicitly.

## API overview

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/` | No | Backend status |
| `GET` | `/api/health` | No | Health + database status |
| `POST` | `/api/user` | No | Register |
| `POST` | `/api/user/login` | No | Log in |
| `GET` | `/api/user` | Bearer | List users |
| `GET` | `/api/user/me` | Bearer | Current profile |
| `GET` | `/api/message/history` | Bearer | Conversation history |

Socket.IO events are authenticated with the same JWT via the handshake
`auth.token`.

## Notes

- Audio/video calls use WebRTC with Google's public STUN servers. For reliable
  calls across restrictive networks, add a TURN server in
  `conversify-client/src/hooks/useWebRTCCall.ts`.
- Camera/microphone access requires `https://` or `localhost`.
- Passwords are hashed with bcrypt and are never returned by the API.
