import * as dns from 'node:dns/promises';
import { BadRequestException } from '@nestjs/common';
import { isPrivateOrReservedIp, UrlExtractorService } from './url-extractor.service';

jest.mock('node:dns/promises', () => ({
  lookup: jest.fn(),
}));

describe('UrlExtractorService SSRF & Parsing Security', () => {
  const service = new UrlExtractorService();

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('blocks loopback, RFC1918, cloud metadata, and normalized IPv6-mapped addresses', async () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.0.1.5')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.1')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('0:0:0:0:0:0:0:1')).toBe(true);
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:7f00:1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:a9fe:a9fe')).toBe(true);
    expect(isPrivateOrReservedIp('64:ff9b::127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);

    // Verify WHATWG URL normalized hex forms are blocked directly
    await expect(service.assertSafePublicUrl('http://[::ffff:127.0.0.1]/')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.assertSafePublicUrl('http://[::ffff:169.254.169.254]/')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.assertSafePublicUrl('http://[64:ff9b::7f00:1]/')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('blocks non-HTTP protocols, embedded credentials, localhost, and private DNS targets', async () => {
    await expect(service.assertSafePublicUrl('file:///etc/passwd')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.assertSafePublicUrl('https://user:pass@example.com/job')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.assertSafePublicUrl('http://localhost:3001/api')).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.assertSafePublicUrl('http://169.254.169.254/latest/meta-data'),
    ).rejects.toThrow(BadRequestException);

    (dns.lookup as jest.Mock).mockResolvedValue([{ address: '10.0.0.12', family: 4 }]);
    await expect(service.assertSafePublicUrl('https://internal.corp.example/job')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('blocks redirects that resolve to private/metadata IPs using pinned fetches', async () => {
    (dns.lookup as jest.Mock).mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    const spy = jest
      .spyOn(
        service as unknown as { performPinnedGet: (...args: unknown[]) => Promise<unknown> },
        'performPinnedGet',
      )
      .mockResolvedValueOnce({
        status: 302,
        location: 'http://[::ffff:169.254.169.254]/latest/meta-data',
        body: '',
      });

    await expect(service.extractFromUrl('https://example.com/jobs/1')).rejects.toThrow(
      BadRequestException,
    );
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('extracts JSON-LD JobPosting metadata and strips unsafe org.sameAs schemes', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@type": "JobPosting",
              "title": "Senior Backend Engineer",
              "employmentType": "FULL_TIME",
              "hiringOrganization": { "name": "Acme Labs", "sameAs": "javascript:alert(1)" },
              "jobLocation": { "address": { "addressLocality": "Bengaluru", "addressCountry": "IN" } },
              "baseSalary": { "currency": "INR", "value": { "minValue": 2500000, "maxValue": 3500000 } }
            }
          </script>
        </head>
      </html>
    `;

    const draft = service.parseHtmlMetadata(html, 'https://acme.example/jobs/123');
    expect(draft.jobTitle).toBe('Senior Backend Engineer');
    expect(draft.companyName).toBe('Acme Labs');
    expect(draft.companyWebsite).toBeNull();
    expect(draft.location).toBe('Bengaluru, IN');
    expect(draft.salaryCurrency).toBe('INR');
    expect(draft.salaryMin).toBe(2500000);
    expect(draft.salaryMax).toBe(3500000);
  });
});
