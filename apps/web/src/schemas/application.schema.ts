import { EmploymentType, Priority, WorkMode } from '@jobtrack/shared';
import { z } from 'zod';

const optionalUrl = z
  .string()
  .trim()
  .refine(
    (val) => val === '' || /^https?:\/\/.+/i.test(val),
    'Enter a valid http:// or https:// URL',
  );

const optionalNonNegativeInt = z
  .string()
  .trim()
  .refine(
    (val) => val === '' || (/^\d+$/.test(val) && Number(val) >= 0),
    'Enter a valid non-negative integer',
  );

export const applicationFormSchema = z
  .object({
    companyName: z.string().trim().min(1, 'Company name is required').max(160),
    companyWebsite: optionalUrl,
    companyLocation: z.string().trim().max(160),
    jobTitle: z.string().trim().min(1, 'Job title is required').max(200),
    jobUrl: optionalUrl,
    location: z.string().trim().max(160),
    workMode: z.union([z.nativeEnum(WorkMode), z.literal('')]),
    employmentType: z.union([z.nativeEnum(EmploymentType), z.literal('')]),
    salaryMin: optionalNonNegativeInt,
    salaryMax: optionalNonNegativeInt,
    salaryCurrency: z.string().trim().max(10),
    experienceLevel: z.string().trim().max(80),
    jobDescription: z.string().max(25000),
    jobSourceId: z.string(),
    currentStatusId: z.string(),
    appliedAt: z.string(),
    priority: z.nativeEnum(Priority),
    notes: z.string().max(25000),
    followUpAt: z.string(),
  })
  .refine(
    (data) => {
      if (data.salaryMin !== '' && data.salaryMax !== '') {
        return Number(data.salaryMin) <= Number(data.salaryMax);
      }
      return true;
    },
    {
      message: 'Minimum salary cannot exceed maximum salary',
      path: ['salaryMax'],
    },
  );

export type ApplicationFormValues = z.infer<typeof applicationFormSchema>;

export const statusUpdateSchema = z.object({
  statusId: z.string().uuid('Select a valid status'),
  notes: z.string().max(2000, 'Notes cannot exceed 2000 characters'),
});

export type StatusUpdateFormValues = z.infer<typeof statusUpdateSchema>;
