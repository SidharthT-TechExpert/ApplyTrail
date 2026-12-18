import { lookup } from 'node:dns/promises';
import * as http from 'node:http';
import * as https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { EmploymentType, type ExtractedJobDraft, WorkMode } from '@jobtrack/shared';
import { BadRequestException, Injectable } from '@nestjs/common';
import * as cheerio from 'cheerio';
import { isPrivateOrReservedIp } from '../../common/utils/network.util';

export { isPrivateOrReservedIp };

const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 8000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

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
