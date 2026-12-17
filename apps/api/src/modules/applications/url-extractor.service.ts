import { lookup } from 'node:dns/promises';
import * as http from 'node:http';
import * as https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { EmploymentType, type ExtractedJobDraft, WorkMode } from '@jobtrack/shared';
import { BadRequestException, Injectable } from '@nestjs/common';
import * as cheerio from 'cheerio';

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 8000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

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

  // Convert trailing dotted-quad IPv4 (e.g., ::ffff:127.0.0.1) to two 16-bit hextets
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

    // ::/128 (unspecified) & ::1/128 (loopback) & ::/96 (IPv4-compatible)
    if (isZeroPrefix96) {
      if (h6 === 0 && (h7 === 0 || h7 === 1)) {
        return true;
      }
      const embeddedV4 = ((h6 << 16) | h7) >>> 0;
      return isBlockedIpv4Int(embeddedV4);
    }

    // ::ffff:0:0/96 (IPv4-mapped IPv6)
    if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0xffff) {
      const embeddedV4 = ((h6 << 16) | h7) >>> 0;
      return isBlockedIpv4Int(embeddedV4);
    }

    // 64:ff9b::/96 & 64:ff9b:1::/48 (NAT64)
    if (h0 === 0x0064 && h1 === 0xff9b) {
      if (h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
        const embeddedV4 = ((h6 << 16) | h7) >>> 0;
        return isBlockedIpv4Int(embeddedV4);
      }
      if (h2 === 0x0001) {
        return true;
      }
    }

    // 100::/64 (discard), 2001::/32 (Teredo), 2001:db8::/32 (documentation), 2002::/16 (6to4)
    if (h0 === 0x0100 && h1 === 0 && h2 === 0 && h3 === 0) return true;
    if (h0 === 0x2001 && (h1 === 0 || h1 === 0x0db8)) return true;
    if (h0 === 0x2002) {
      const embeddedV4 = ((h1 << 16) | h2) >>> 0;
      if (isBlockedIpv4Int(embeddedV4)) return true;
    }

    // fc00::/7 (ULA), fe80::/10 (link-local), fec0::/10 (site-local), ff00::/8 (multicast)
    if ((h0 & 0xfe00) === 0xfc00) return true;
    if ((h0 & 0xffc0) === 0xfe80) return true;
    if ((h0 & 0xffc0) === 0xfec0) return true;
    if ((h0 & 0xff00) === 0xff00) return true;

    return false;
  }

  return true;
}

function mapEmploymentType(raw: unknown): EmploymentType | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const norm = raw.toUpperCase();
  if (norm.includes('FULL')) return EmploymentType.FULL_TIME;
  if (norm.includes('PART')) return EmploymentType.PART_TIME;
  if (norm.includes('CONTRACT') || norm.includes('TEMPORARY')) return EmploymentType.CONTRACT;
  if (norm.includes('INTERN')) return EmploymentType.INTERNSHIP;
  return null;
}

function mapWorkMode(raw: string | null): WorkMode | null {
  if (!raw) {
    return null;
  }
  const norm = raw.toLowerCase();
  if (norm.includes('remote') || norm.includes('telecommute')) return WorkMode.REMOTE;
  if (norm.includes('hybrid')) return WorkMode.HYBRID;
  if (norm.includes('on-site') || norm.includes('onsite')) return WorkMode.ONSITE;
  return null;
}

function findJobPostingNode(node: unknown): Record<string, unknown> | null {
  if (!node) {
    return null;
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJobPostingNode(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === 'object') {
    const record = node as Record<string, unknown>;
    const rawType = record['@type'];
    const types = Array.isArray(rawType) ? rawType : [rawType];
    if (types.some((t) => typeof t === 'string' && t.toLowerCase() === 'jobposting')) {
      return record;
    }
    if (record['@graph']) {
      return findJobPostingNode(record['@graph']);
    }
  }
  return null;
}

interface ResolvedSafeTarget {
  url: URL;
  pinnedAddress: string;
  pinnedFamily: 4 | 6;
}

interface HttpFetchResult {
  status: number;
  location: string | null;
  body: string;
}

@Injectable()
export class UrlExtractorService {
  async assertSafePublicUrl(rawUrl: string): Promise<ResolvedSafeTarget> {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      throw new BadRequestException('Invalid job URL');
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new BadRequestException('Only HTTP and HTTPS job URLs are permitted');
    }
    if (parsed.username || parsed.password) {
      throw new BadRequestException('Job URL cannot include embedded credentials');
    }

    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
      !hostname ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      throw new BadRequestException('Internal or localhost URLs are not allowed');
    }

    const ipVersion = isIP(hostname);
    if (ipVersion === 4 || ipVersion === 6) {
      if (isPrivateOrReservedIp(hostname)) {
        throw new BadRequestException('Private or reserved IP addresses are not allowed');
      }
      return { url: parsed, pinnedAddress: hostname, pinnedFamily: ipVersion };
    }

    let records: Array<{ address: string; family: number }>;
    try {
      records = await lookup(hostname, { all: true });
    } catch {
      throw new BadRequestException('Unable to resolve job URL hostname');
    }

    if (records.length === 0 || records.some((r) => isPrivateOrReservedIp(r.address))) {
      throw new BadRequestException('Job URL resolves to a blocked or private IP address');
    }

    const primary = records[0]!;
    const family = isIP(primary.address) === 6 ? 6 : 4;
    return { url: parsed, pinnedAddress: primary.address, pinnedFamily: family };
  }

  protected async performPinnedGet(target: ResolvedSafeTarget): Promise<HttpFetchResult> {
    const client = target.url.protocol === 'https:' ? https : http;
    const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
      if (options.all) {
        callback(null, [{ address: target.pinnedAddress, family: target.pinnedFamily }]);
      } else {
        callback(null, target.pinnedAddress, target.pinnedFamily);
      }
    };

    return new Promise<HttpFetchResult>((resolve, reject) => {
      const req = client.request(
        target.url,
        {
          method: 'GET',
          lookup: pinnedLookup,
          timeout: FETCH_TIMEOUT_MS,
          headers: {
            'User-Agent': 'JobTrackMetadataBot/1.0 (+https://jobtrack.local)',
            Accept: 'text/html,application/xhtml+xml',
          },
        },
        (res) => {
          const status = res.statusCode ?? 0;
          const rawLocation = res.headers.location;
          const location = Array.isArray(rawLocation)
            ? (rawLocation[0] ?? null)
            : (rawLocation ?? null);

          if (status >= 300 && status < 400) {
            res.resume();
            resolve({ status, location, body: '' });
            return;
          }

          if (status < 200 || status >= 300) {
            res.resume();
            resolve({ status, location: null, body: '' });
            return;
          }

          const contentLength = res.headers['content-length'];
          if (contentLength && Number(contentLength) > MAX_RESPONSE_BYTES) {
            res.destroy();
            reject(new BadRequestException('Job page exceeds maximum supported response size'));
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;
          res.on('data', (chunk: Buffer) => {
            totalBytes += chunk.byteLength;
            if (totalBytes > MAX_RESPONSE_BYTES) {
              res.destroy();
              reject(new BadRequestException('Job page exceeds maximum supported response size'));
              return;
            }
            chunks.push(chunk);
          });
          res.on('end', () => {
            resolve({ status, location: null, body: Buffer.concat(chunks).toString('utf8') });
          });
          res.on('error', (err) => reject(err));
        },
      );

      req.on('timeout', () => {
        req.destroy(new Error('Request timed out'));
      });
      req.on('error', (err) => reject(err));
      req.end();
    });
  }

  async extractFromUrl(rawUrl: string): Promise<{
    extractionStatus: 'success' | 'partial' | 'failed';
    message: string;
    draft: ExtractedJobDraft;
  }> {
    let target = await this.assertSafePublicUrl(rawUrl);

    let result: HttpFetchResult | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const res = await this.performPinnedGet(target);

      if (res.status >= 300 && res.status < 400) {
        if (!res.location || hop === MAX_REDIRECTS) {
          return {
            extractionStatus: 'failed',
            message: 'Too many redirects while fetching job URL; fill details manually.',
            draft: this.emptyDraft(target.url.toString()),
          };
        }
        let nextUrl: URL;
        try {
          nextUrl = new URL(res.location, target.url);
        } catch {
          return {
            extractionStatus: 'failed',
            message: 'Invalid redirect URL; please fill details manually.',
            draft: this.emptyDraft(target.url.toString()),
          };
        }
        target = await this.assertSafePublicUrl(nextUrl.toString());
        continue;
      }

      result = res;
      break;
    }

    if (!result || result.status < 200 || result.status >= 300) {
      return {
        extractionStatus: 'failed',
        message:
          result && [401, 403, 429].includes(result.status)
            ? 'This job page restricts automated access or requires sign-in. Please complete details manually.'
            : 'Unable to fetch job page metadata. Please complete details manually.',
        draft: this.emptyDraft(target.url.toString()),
      };
    }

    const draft = this.parseHtmlMetadata(result.body, target.url.toString());
    const hasCore = Boolean(draft.jobTitle && draft.companyName);
    const hasAny = Boolean(draft.jobTitle || draft.companyName || draft.jobDescription);

    return {
      extractionStatus: hasCore ? 'success' : hasAny ? 'partial' : 'failed',
      message: hasCore
        ? 'Extracted public job details. Review and edit before saving.'
        : hasAny
          ? 'Partially extracted job details. Please review and complete remaining fields.'
          : 'No structured job details were detected on this page. Please fill manually.',
      draft,
    };
  }

  private emptyDraft(jobUrl: string): ExtractedJobDraft {
    return {
      companyName: null,
      companyWebsite: null,
      jobTitle: null,
      jobUrl,
      jobDescription: null,
      location: null,
      employmentType: null,
      workMode: null,
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: null,
    };
  }

  private sanitizeHttpUrl(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    try {
      const parsed = new URL(raw.trim());
      return ['http:', 'https:'].includes(parsed.protocol) ? parsed.toString() : null;
    } catch {
      return null;
    }
  }

  parseHtmlMetadata(html: string, jobUrl: string): ExtractedJobDraft {
    const $ = cheerio.load(html);
    const draft = this.emptyDraft(jobUrl);

    $('script[type="application/ld+json"]').each((_idx, el) => {
      try {
        const parsed = JSON.parse($(el).text());
        const posting = findJobPostingNode(parsed);
        if (!posting) {
          return;
        }
        if (typeof posting.title === 'string') {
          draft.jobTitle = posting.title.trim();
        }
        if (typeof posting.description === 'string') {
          draft.jobDescription = cheerio.load(posting.description).text().trim().slice(0, 8000);
        }
        const org = posting.hiringOrganization as Record<string, unknown> | undefined;
        if (org) {
          if (typeof org.name === 'string') draft.companyName = org.name.trim();
          draft.companyWebsite = this.sanitizeHttpUrl(org.sameAs);
        }
        draft.employmentType = mapEmploymentType(posting.employmentType);
        const locType =
          typeof posting.jobLocationType === 'string' ? posting.jobLocationType : null;
        if (locType) {
          draft.workMode = mapWorkMode(locType);
        }
        const jobLoc = Array.isArray(posting.jobLocation)
          ? (posting.jobLocation[0] as Record<string, unknown> | undefined)
          : (posting.jobLocation as Record<string, unknown> | undefined);
        const address = jobLoc?.address as Record<string, unknown> | undefined;
        if (address) {
          const parts = [
            address.addressLocality,
            address.addressRegion,
            address.addressCountry,
          ].filter((p): p is string => typeof p === 'string' && p.trim().length > 0);
          if (parts.length > 0) {
            draft.location = parts.join(', ');
          }
        }
        const baseSalary = posting.baseSalary as Record<string, unknown> | undefined;
        if (baseSalary) {
          if (typeof baseSalary.currency === 'string') {
            draft.salaryCurrency = baseSalary.currency.trim().toUpperCase();
          }
          const value = baseSalary.value as Record<string, unknown> | undefined;
          if (value) {
            if (typeof value.minValue === 'number') draft.salaryMin = Math.round(value.minValue);
            if (typeof value.maxValue === 'number') draft.salaryMax = Math.round(value.maxValue);
            if (typeof value.value === 'number' && !draft.salaryMin) {
              draft.salaryMin = Math.round(value.value);
            }
          }
        }
      } catch {
        // Ignore malformed JSON-LD script blocks
      }
    });

    if (!draft.jobTitle) {
      draft.jobTitle =
        $('meta[property="og:title"]').attr('content')?.trim() || $('title').text().trim() || null;
    }
    if (!draft.companyName) {
      draft.companyName = $('meta[property="og:site_name"]').attr('content')?.trim() || null;
    }
    if (!draft.jobDescription) {
      draft.jobDescription =
        $('meta[property="og:description"]').attr('content')?.trim() ||
        $('meta[name="description"]').attr('content')?.trim() ||
        null;
    }
    if (!draft.workMode) {
      draft.workMode = mapWorkMode(`${draft.location ?? ''} ${draft.jobTitle ?? ''}`);
    }

    return draft;
  }
}
