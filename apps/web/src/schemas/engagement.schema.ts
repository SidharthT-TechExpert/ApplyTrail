import { InterviewOutcome, InterviewType, ReminderType } from '@jobtrack/shared';
import { z } from 'zod';

export const interviewFormSchema = z.object({
  applicationId: z.string().uuid('Select an application'),
  roundName: z.string().trim().min(1, 'Round name is required').max(160),
  interviewType: z.nativeEnum(InterviewType),
  scheduledAt: z.string().min(1, 'Interview date and time is required'),
  durationMinutes: z.number().int().min(5).max(480),
  timezone: z.string().trim().min(2).max(64),
  meetingUrl: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!val) return true;
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'Enter a valid http/https URL' },
    )
    .optional(),
  interviewerName: z.string().max(160).optional(),
  interviewerDetails: z.string().max(1000).optional(),
  preparationNotes: z.string().max(8000).optional(),
  questionsToPrepare: z.string().max(8000).optional(),
  outcome: z.nativeEnum(InterviewOutcome),
  feedback: z.string().max(8000).optional(),
  followUpNotes: z.string().max(4000).optional(),
});

export type InterviewFormValues = z.infer<typeof interviewFormSchema>;

export const reminderFormSchema = z.object({
  applicationId: z.string().uuid('Select an application'),
  interviewId: z.string().uuid().optional().or(z.literal('')),
  type: z.nativeEnum(ReminderType),
  title: z.string().trim().min(1, 'Title is required').max(200),
  message: z.string().max(2000).optional(),
  dueAt: z.string().min(1, 'Due date and time is required'),
});

export type ReminderFormValues = z.infer<typeof reminderFormSchema>;

export const preferencesFormSchema = z.object({
  timezone: z.string().trim().min(2, 'Timezone is required').max(64),
  defaultReminderDays: z.number().int().min(1).max(90),
  followUpAfterApplyDays: z.number().int().min(1).max(90),
  noResponseDays: z.number().int().min(1).max(180),
  inApp: z.boolean(),
  email: z.boolean(),
  browserPush: z.boolean(),
});

export type PreferencesFormValues = z.infer<typeof preferencesFormSchema>;
