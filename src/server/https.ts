import { readFile } from "node:fs/promises";
import selfsigned from "selfsigned";
import { getLanIpv4Addresses } from "./network";

/** PEM credentials accepted by Node's HTTPS server. */
export interface HttpsCredentials {
  key: string;
  cert: string;
}

/**
 * Loads HTTPS credentials from disk when `HTTPS_KEY_PATH` and
 * `HTTPS_CERT_PATH` are set. Otherwise generates a self-signed certificate
 * that covers localhost and every current LAN IPv4 address.
 *
 * Mobile browsers only allow camera/microphone access from a secure context,
 * so HTTPS is required when testing calls from another device.
 */
export const loadHttpsCredentials = async (): Promise<HttpsCredentials> => {
  const keyPath = process.env.HTTPS_KEY_PATH?.trim();
  const certPath = process.env.HTTPS_CERT_PATH?.trim();

  if (keyPath && certPath) {
    const [key, cert] = await Promise.all([
      readFile(keyPath, "utf8"),
      readFile(certPath, "utf8"),
    ]);

    return { key, cert };
  }

  const altNames = [
    { type: 2 as const, value: "localhost" },
    { type: 7 as const, ip: "127.0.0.1" },
    { type: 7 as const, ip: "::1" },
    ...getLanIpv4Addresses().map((ip) => ({ type: 7 as const, ip })),
  ];

  const pems = await selfsigned.generate(
    [{ name: "commonName", value: "conversify.local" }],
    {
      notAfterDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      keySize: 2048,
      algorithm: "sha256",
      extensions: [
        { name: "basicConstraints", cA: true },
        {
          name: "keyUsage",
          digitalSignature: true,
          keyEncipherment: true,
          keyCertSign: true,
        },
        { name: "extKeyUsage", serverAuth: true },
        { name: "subjectAltName", altNames },
      ],
    },
  );

  return { key: pems.private, cert: pems.cert };
};
