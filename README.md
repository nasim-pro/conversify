# Conversify

Conversify is a real-time chat application with audio and video calls.

It is now a **single Next.js application**. The UI, REST API, database models,
and WebRTC signaling live in the same project and ship from the same origin.

- **Framework:** Next.js 15 (App Router) + React 19 + Tailwind CSS
- **API:** Next.js Route Handlers under `src/app/api`
- **Real-time:** Socket.IO attached to the same Next.js HTTP server
- **Database:** MongoDB (Mongoose)
- **Calls:** WebRTC with Socket.IO signaling

> Next.js Route Handlers cannot host WebSocket connections, so `server.ts` is a
> small custom server that hands HTTP requests to Next.js and attaches
> Socket.IO to the same port. There is no Express anywhere in the project.

## Features

- Email/password registration and JWT login
- Live one-to-one messaging with conversation history
- Unread badges and last-message previews in the contact list
- WhatsApp-style delivery ticks: sent, delivered, and seen
- Online/offline presence and typing indicators
- WebRTC audio and video calls with mute/camera controls
- Incoming call screen that opens automatically from any view
- Responsive layout for phones, tablets, and laptops
- LAN URLs printed on startup, plus optional HTTPS for device testing
- Searchable contact list, avatars, loading/error/empty states
- Mobile back navigation and safe-area support
- Graceful handling of dropped browser connections
- Typed Socket.IO event contracts shared by client and server
- Consistent API response envelopes and centralised error handling

## Project structure

```text
.
├── server.ts                        # Custom Next.js + Socket.IO entry point
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── route.ts             # API index
│   │   │   ├── health/route.ts      # Health + database status
│   │   │   ├── users/
│   │   │   │   ├── route.ts         # Register + list users
│   │   │   │   ├── login/route.ts   # Log in
│   │   │   │   └── me/route.ts      # Current profile
│   │   │   └── messages/
│   │   │       ├── conversations/route.ts # Previews + unread counts
│   │   │       └── history/route.ts       # Conversation history
│   │   ├── login/page.tsx
│   │   ├── register/page.tsx
│   │   ├── page.tsx                 # Chat workspace
│   │   ├── layout.tsx
│   │   ├── error.tsx
│   │   ├── loading.tsx
│   │   └── not-found.tsx
│   ├── components/
│   │   ├── auth/AuthLayout.tsx
│   │   ├── call/CallPanel.tsx
│   │   ├── chat/ChatWindow.tsx
│   │   ├── chat/CommunicationPanel.tsx
│   │   ├── chat/UserList.tsx
│   │   └── ui/Avatar.tsx
│   ├── hooks/
│   │   ├── usePresence.ts
│   │   └── useWebRTCCall.ts
│   ├── lib/
│   │   ├── api-client.ts            # Same-origin API fetch helper
│   │   ├── auth-session.ts          # localStorage session helpers
│   │   └── socket-client.ts         # Typed Socket.IO client
│   ├── server/
│   │   ├── auth/                    # JWT signing/verification + guards
│   │   ├── db/mongoose.ts           # Cached MongoDB connection
│   │   ├── http/response.ts         # API response helpers
│   │   ├── models/                  # Mongoose models
│   │   ├── services/                # User and message business logic
│   │   ├── socket/                  # Presence, messaging, call signaling
│   │   ├── constants.ts
│   │   ├── env.ts
│   │   ├── errors.ts
│   │   ├── https.ts                 # Certificate loading/generation
│   │   ├── network.ts               # LAN address discovery
│   │   └── validation.ts
│   └── types/                       # Shared client/server TypeScript types
├── public/
├── next.config.ts
├── tailwind.config.ts
├── postcss.config.mjs
├── eslint.config.mjs
└── package.json
```

## Prerequisites

- Node.js 20+
- MongoDB running locally (or a MongoDB connection string)

## Setup

Install dependencies:

```bash
npm install
```

Create the environment file:

```bash
cp .env.example .env
```

The defaults work with a local MongoDB at
`mongodb://127.0.0.1:27017/conversify`.

## Run the app

```bash
npm run dev
```

Open `http://localhost:3000`. The UI, `/api/*` routes, and Socket.IO all use
that one port.

On startup the server prints both the local and network URLs, similar to
`create-next-app`:

```text
  Conversify is ready
  - Local:   http://localhost:3000
  - Network: http://192.168.1.42:3000
```

To open the app from a phone on the same Wi-Fi network:

```bash
npm run dev:lan
```

Then browse to the printed `Network` URL.

### Testing calls from another device

Browsers only allow camera and microphone access from a secure context, so
plain `http://<lan-ip>` will block calls on a phone. Use the HTTPS script:

```bash
npm run dev:https
```

Open the printed `https://<lan-ip>:3000` URL on the device and accept the
self-signed certificate warning once. The certificate covers localhost and all
current LAN IPv4 addresses; restart the server after changing networks so it is
regenerated with the new address.

In production, add the network origin to `CLIENT_ORIGINS`, for example
`https://192.168.1.42:3000`, so Socket.IO accepts connections from that URL.

Register two accounts (one normal browser window and one private window) and
start chatting or calling.

## Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Switches Next.js between dev and production |
| `PORT` | `3000` | HTTP and Socket.IO port |
| `SERVER_HOST` | `0.0.0.0` | Interface the server binds to |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/conversify` | MongoDB connection string |
| `JWT_SECRET` | dev fallback | **Required in production** |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CLIENT_ORIGINS` | `http://localhost:3000,...` | Comma-separated allowed Socket.IO origins |
| `HTTPS` | `false` | Serve HTTPS, required for camera/mic on other devices |
| `HTTPS_KEY_PATH` | unset | Optional existing private key; enables HTTPS |
| `HTTPS_CERT_PATH` | unset | Optional existing certificate; enables HTTPS |

Because the frontend and API share an origin, no `NEXT_PUBLIC_API_URL` is
needed. When `HTTPS_KEY_PATH` and `HTTPS_CERT_PATH` are unset, `HTTPS=true`
generates a self-signed certificate for localhost and the current LAN IPs.

## API overview

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api` | No | API information |
| `GET` | `/api/health` | No | Health + database status |
| `POST` | `/api/users` | No | Register and receive a JWT |
| `POST` | `/api/users/login` | No | Log in |
| `GET` | `/api/users` | Bearer | List contacts (excluding yourself) |
| `GET` | `/api/users/me` | Bearer | Current profile |
| `GET` | `/api/messages/conversations` | Bearer | Latest message + unread count per contact |
| `GET` | `/api/messages/history` | Bearer | Conversation history |

Socket.IO events are authenticated with the same JWT via the handshake
`auth.token` or an `Authorization` header.

### Socket.IO events

| Direction | Event | Purpose |
| --- | --- | --- |
| Client → Server | `presence:get` | Request the online-user snapshot |
| Server → Client | `presence:update` | Broadcast the online-user list |
| Client → Server | `message:send` | Persist and deliver a message |
| Server → Client | `message:receive` | Deliver a new message |
| Server → Client | `message:delivered` | The peer's device received your messages |
| Client → Server | `message:mark-seen` | Mark the open conversation as read |
| Server → Client | `message:seen` | The peer read your messages |
| Client → Server | `typing:update` | Start/stop a typing indicator |
| Client → Server | `call:offer` / `call:answer` / `call:candidate` | WebRTC signaling |
| Both | `call:end` | End a call |
| Client → Server | `call:reject` | Decline a call |
| Server → Client | `call:rejected` / `call:unavailable` | Call failure notices |

## Production build

```bash
npm run build
npm start
```

`npm run build` builds the Next.js app. `npm start` runs the custom server in
production mode, serving both Next.js and Socket.IO from `PORT`.

## Checks

```bash
npm run typecheck          # TypeScript checks
npm run lint               # ESLint
npm run smoke              # End-to-end API + Socket.IO smoke test
```

`npm run smoke` expects the dev server to be running at
`http://127.0.0.1:3000` and creates two throwaway test accounts. It covers
registration, login, contacts, unread counts, delivery/seen receipts, offline
delivery upgrades, and persisted history.

## Notes

- Audio/video calls use WebRTC with Google's public STUN servers. For reliable
  calls across restrictive networks, add a TURN server in
  `src/hooks/useWebRTCCall.ts`.
- Camera/microphone access requires `https://` or `localhost`. Use
  `npm run dev:https` when testing calls from another device.
- Message status is stored as `sent`, `delivered`, or `seen`. Messages written
  before this field existed are treated as `sent`.
- Passwords are hashed with bcrypt and are never returned by the API.
- API responses use `{ success, message?, data? }`, and authenticated responses
  are sent with `Cache-Control: no-store`.
