import { z } from 'zod';

export const csvMappingFormSchema = z.object({
  mapping: z
    .record(z.string(), z.string().optional())
    .refine((m) => Boolean(m.companyName), {
      message: 'Company Name mapping is required',
      path: ['companyName'],
    })
    .refine((m) => Boolean(m.jobTitle), {
      message: 'Job Title mapping is required',
      path: ['jobTitle'],
    }),
  skipDuplicates: z.boolean(),
});

export type CsvMappingFormValues = z.infer<typeof csvMappingFormSchema>;
