import { networkInterfaces } from "node:os";

/**
 * Returns the machine's non-internal IPv4 addresses.
 * These are the addresses a phone or another laptop can use on the same
 * network, matching the "Network" URLs that Next.js normally prints.
 */
export const getLanIpv4Addresses = (): string[] => {
  const addresses = new Set<string>();

  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal) {
        addresses.add(entry.address);
      }
    }
  }

  return Array.from(addresses);
};
