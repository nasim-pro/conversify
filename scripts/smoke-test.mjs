import { io } from "socket.io-client";

const baseUrl = "http://127.0.0.1:3000";
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Polls the health endpoint until the dev server is accepting requests. */
async function waitForHealth() {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.ok) {
        console.log("health:", await response.json());
        return;
      }
    } catch {
      // Server is still starting.
    }
    await wait(500);
  }
  throw new Error("Server did not become ready");
}

/** Performs a JSON request and throws on any non-2xx response. */
async function jsonRequest(path, { token, ...init } = {}) {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(`${init.method ?? "GET"} ${path} failed (${response.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

/** Opens an authenticated Socket.IO connection and resolves on connect. */
function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const socket = io(baseUrl, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
    });
    const timer = setTimeout(() => reject(new Error("Socket connect timeout")), 8000);
    socket.on("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

/** Runs the full API + Socket.IO smoke scenario. */
async function main() {
  await waitForHealth();

  const stamp = Date.now();
  const aliceEmail = `alice.${stamp}@example.com`;
  const bobEmail = `bob.${stamp}@example.com`;
  const password = "secret123";

  const alice = await jsonRequest("/api/users", {
    method: "POST",
    body: JSON.stringify({ name: "Alice Smoke", email: aliceEmail, password }),
  });
  const bob = await jsonRequest("/api/users", {
    method: "POST",
    body: JSON.stringify({ name: "Bob Smoke", email: bobEmail, password }),
  });

  console.log("registered:", alice.user.name, bob.user.name);

  const login = await jsonRequest("/api/users/login", {
    method: "POST",
    body: JSON.stringify({ email: aliceEmail, password }),
  });
  console.log("login token length:", login.token.length);

  const profile = await jsonRequest("/api/users/me", { token: login.token });
  if (profile.user._id !== alice.user._id) throw new Error("Profile mismatch");

  const contacts = await jsonRequest("/api/users", { token: login.token });
  if (!contacts.data.some((user) => user._id === bob.user._id)) {
    throw new Error("Contact list did not include Bob");
  }
  if (contacts.data.some((user) => user._id === alice.user._id)) {
    throw new Error("Contact list included the caller");
  }
  console.log("contacts:", contacts.data.length);

  const history = await jsonRequest(
    `/api/messages/history?selectedUserId=${bob.user._id}&limit=10`,
    { token: login.token },
  );
  console.log("initial history:", history.messages.length);

  const aliceSocket = await connectSocket(alice.token);
  const bobSocket = await connectSocket(bob.token);

  const presence = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("presence:get timeout")), 5000);
    aliceSocket.emit("presence:get", (ids) => {
      clearTimeout(timer);
      resolve(ids);
    });
  });
  if (!presence.includes(alice.user._id) || !presence.includes(bob.user._id)) {
    throw new Error(`Presence snapshot incomplete: ${presence.join(",")}`);
  }
  console.log("presence:", presence.length);

  const received = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("message receive timeout")), 5000);
    bobSocket.on("message:receive", (message) => {
      clearTimeout(timer);
      resolve(message);
    });
  });

  const ack = await new Promise((resolve) => {
    aliceSocket.emit(
      "message:send",
      { receiverId: bob.user._id, message: "Hello from the smoke test" },
      resolve,
    );
  });
  if (!ack.ok) throw new Error(`Message send failed: ${ack.error}`);

  const delivered = await received;
  if (delivered.message !== "Hello from the smoke test") {
    throw new Error("Delivered message did not match");
  }
  console.log("socket message delivered:", delivered._id);

  const updatedHistory = await jsonRequest(
    `/api/messages/history?selectedUserId=${bob.user._id}&limit=10`,
    { token: login.token },
  );
  if (updatedHistory.messages.length !== 1) {
    throw new Error("History did not persist the message");
  }
  console.log("persisted history:", updatedHistory.messages.length);

  aliceSocket.close();
  bobSocket.close();
  console.log("SMOKE TEST PASSED");
}

main().catch((error) => {
  console.error("SMOKE TEST FAILED:", error);
  process.exit(1);
});
