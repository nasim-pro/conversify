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

  // Alice sends while Bob is online, so the message should be delivered at once.
  const ack = await new Promise((resolve) => {
    aliceSocket.emit(
      "message:send",
      { receiverId: bob.user._id, message: "Hello from the smoke test" },
      resolve,
    );
  });
  if (!ack.ok) throw new Error(`Message send failed: ${ack.error}`);
  if (ack.message.status !== "delivered") {
    throw new Error(`Expected delivered ack, got ${ack.message.status}`);
  }

  const delivered = await received;
  if (delivered.message !== "Hello from the smoke test") {
    throw new Error("Delivered message did not match");
  }
  if (delivered.status !== "delivered") {
    throw new Error(`Expected delivered message, got ${delivered.status}`);
  }
  console.log("socket message delivered:", delivered._id, delivered.status);

  // Bob has one unread conversation until he marks it as seen.
  const bobConversations = await jsonRequest("/api/messages/conversations", {
    token: bob.token,
  });
  const bobSummary = bobConversations.conversations.find(
    (conversation) => conversation.userId === alice.user._id,
  );
  if (!bobSummary || bobSummary.unreadCount !== 1) {
    throw new Error(
      `Expected one unread message, got ${JSON.stringify(bobSummary)}`,
    );
  }
  console.log("unread before seen:", bobSummary.unreadCount);

  const seenReceipt = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("message seen timeout")), 5000);
    aliceSocket.on("message:seen", (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

  const seenAck = await new Promise((resolve) => {
    bobSocket.emit(
      "message:mark-seen",
      { peerId: alice.user._id },
      resolve,
    );
  });
  if (!seenAck.ok || seenAck.updated !== 1) {
    throw new Error(`Expected one seen update, got ${JSON.stringify(seenAck)}`);
  }

  const seen = await seenReceipt;
  if (seen.by !== bob.user._id) {
    throw new Error("Seen receipt came from the wrong user");
  }

  const seenConversations = await jsonRequest("/api/messages/conversations", {
    token: bob.token,
  });
  const seenSummary = seenConversations.conversations.find(
    (conversation) => conversation.userId === alice.user._id,
  );
  if (!seenSummary || seenSummary.unreadCount !== 0) {
    throw new Error("Unread count did not reset after seen");
  }
  console.log("seen receipt and unread reset:", seen.by);

  // Now test offline delivery: close Bob, send, then reconnect Bob.
  bobSocket.close();
  await wait(400);

  const sentWhileOffline = await new Promise((resolve) => {
    aliceSocket.emit(
      "message:send",
      { receiverId: bob.user._id, message: "Sent while you were away" },
      resolve,
    );
  });
  if (!sentWhileOffline.ok || sentWhileOffline.message.status !== "sent") {
    throw new Error(
      `Expected a sent message while offline, got ${JSON.stringify(sentWhileOffline)}`,
    );
  }
  console.log("offline message status:", sentWhileOffline.message.status);

  const deliveredReceipt = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("delivered receipt timeout")), 8000);
    aliceSocket.on("message:delivered", (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });

  const reconnectedBobSocket = await connectSocket(bob.token);
  const deliveredForOffline = await deliveredReceipt;
  if (deliveredForOffline.by !== bob.user._id) {
    throw new Error("Delivery receipt came from the wrong user");
  }
  console.log("delivery receipt after reconnect:", deliveredForOffline.by);

  const updatedHistory = await jsonRequest(
    `/api/messages/history?selectedUserId=${bob.user._id}&limit=10`,
    { token: login.token },
  );
  if (updatedHistory.messages.length !== 2) {
    throw new Error("History did not persist both messages");
  }
  if (!updatedHistory.messages.every((message) => message.status !== "sent")) {
    throw new Error("Offline message was not upgraded to delivered");
  }
  console.log("persisted history:", updatedHistory.messages.length);

  aliceSocket.close();
  reconnectedBobSocket.close();
  console.log("SMOKE TEST PASSED");
}

main().catch((error) => {
  console.error("SMOKE TEST FAILED:", error);
  process.exit(1);
});
