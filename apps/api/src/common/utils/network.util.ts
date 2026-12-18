import { isIP } from 'node:net';

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) {
    return null;
  }
  let acc = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) {
      return null;
    }
    const num = Number(part);
    if (num < 0 || num > 255) {
      return null;
    }
    acc = (acc << 8) | num;
  }
  return acc >>> 0;
}

function inCidr4(ipInt: number, base: string, maskBits: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) {
    return true;
  }
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

function isBlockedIpv4Int(ipInt: number): boolean {
  return (
    inCidr4(ipInt, '0.0.0.0', 8) ||
    inCidr4(ipInt, '10.0.0.0', 8) ||
    inCidr4(ipInt, '100.64.0.0', 10) ||
    inCidr4(ipInt, '127.0.0.0', 8) ||
    inCidr4(ipInt, '169.254.0.0', 16) ||
    inCidr4(ipInt, '172.16.0.0', 12) ||
    inCidr4(ipInt, '192.0.0.0', 24) ||
    inCidr4(ipInt, '192.0.2.0', 24) ||
    inCidr4(ipInt, '192.168.0.0', 16) ||
    inCidr4(ipInt, '198.18.0.0', 15) ||
    inCidr4(ipInt, '198.51.100.0', 24) ||
    inCidr4(ipInt, '203.0.113.0', 24) ||
    inCidr4(ipInt, '224.0.0.0', 4) ||
    inCidr4(ipInt, '240.0.0.0', 4)
  );
}

function parseIpv6Hextets(rawIp: string): number[] | null {
  let ip = rawIp.trim().toLowerCase().split('%')[0] ?? '';
  if (isIP(ip) !== 6) {
    return null;
  }

  const lastColon = ip.lastIndexOf(':');
  const tail = ip.slice(lastColon + 1);
  if (tail.includes('.')) {
    const v4Int = ipv4ToInt(tail);
    if (v4Int === null) return null;
    const hi = ((v4Int >>> 16) & 0xffff).toString(16);
    const lo = (v4Int & 0xffff).toString(16);
    ip = `${ip.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const doubleColonParts = ip.split('::');
  if (doubleColonParts.length > 2) {
    return null;
  }

  const left = doubleColonParts[0] ? doubleColonParts[0].split(':').filter(Boolean) : [];
  const right = doubleColonParts[1] ? doubleColonParts[1].split(':').filter(Boolean) : [];

  let groups: string[];
  if (doubleColonParts.length === 2) {
    const missing = 8 - (left.length + right.length);
    if (missing < 1) return null;
    groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  } else {
    groups = left;
  }

  if (groups.length !== 8) {
    return null;
  }

  const hextets: number[] = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    hextets.push(Number.parseInt(g, 16));
  }
  return hextets;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().split('%')[0] ?? '';
  const version = isIP(ip);
  if (version === 4) {
    const ipInt = ipv4ToInt(ip);
    return ipInt === null ? true : isBlockedIpv4Int(ipInt);
  }

  if (version === 6) {
    const h = parseIpv6Hextets(ip);
    if (!h) {
      return true;
    }

    const [h0 = 0, h1 = 0, h2 = 0, h3 = 0, h4 = 0, h5 = 0, h6 = 0, h7 = 0] = h;
    const isZeroPrefix96 = h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0;

    if (isZeroPrefix96) {
      if (h6 === 0 && (h7 === 0 || h7 === 1)) {
        return true;
      }
      const embeddedV4 = ((h6 << 16) | h7) >>> 0;
      return isBlockedIpv4Int(embeddedV4);
    }

    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
      const embeddedV4 = ((h6 << 16) | h7) >>> 0;
      return isBlockedIpv4Int(embeddedV4);
    }

    if (h0 === 0x0064 && h1 === 0xff9b) {
      if (h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
        const embeddedV4 = ((h6 << 16) | h7) >>> 0;
        return isBlockedIpv4Int(embeddedV4);
      }
      if (h2 === 0x0001) {
        return true;
      }
    }

    if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) return true;
    if (h0 === 0x2001 && (h1 === 0 || h1 === 0x0db8)) return true;
    if (h0 === 0x2002) {
      const embeddedV4 = ((h1 << 16) | h2) >>> 0;
      if (isBlockedIpv4Int(embeddedV4)) return true;
    }

    if ((h0 & 0xfe00) === 0xfc00) return true;
    if ((h0 & 0xffc0) === 0xfe80) return true;
    if ((h0 & 0xffc0) === 0xfec0) return true;
    if ((h0 & 0xff00) === 0xff00) return true;

    return false;
  }

  return true;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
