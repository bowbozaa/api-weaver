import { lookup } from "dns/promises";
import { BlockList, isIPv6 } from "net";

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}

function isPublicAddress(address: string): boolean {
  if (!isIPv6(address)) return !blocked.check(address, "ipv4");
  // Global unicast (2000::/3) only, minus 6to4 and NAT64-style embeddings of IPv4.
  return /^[23]/.test(address) && address.split(":")[0].length === 4 && !/^2002:/i.test(address);
}

// Refuses URLs that lead to loopback, private or cloud-metadata addresses.
// The later fetch resolves DNS again, so this does not stop DNS rebinding.
export async function assertPublicUrl(url: string): Promise<void> {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") {
    throw new Error("URL must use http or https");
  }
  const addresses = await lookup(hostname.replace(/^\[|\]$/g, ""), { all: true });
  if (!addresses.every(({ address }) => isPublicAddress(address))) {
    throw new Error("URL must not point to a private or internal address");
  }
}
