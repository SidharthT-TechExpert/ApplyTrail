import { zodResolver } from '@hookform/resolvers/zod';
import { DEFAULT_REMINDER_SETTINGS, DEFAULT_TIMEZONE } from '@jobtrack/shared';
import { BellRing, Check, ShieldCheck, UserCircle2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth, useChangePassword, useUpdateProfile } from '@/hooks/use-auth';
import {
  useFetchVapidPublicKeyMutation,
  useRegisterPushSubscriptionMutation,
  useUpdateUserPreferencesMutation,
  useUserPreferencesQuery,
} from '@/hooks/use-engagement';
import { ApiClientError } from '@/lib/api-client';
import {
  type ChangePasswordFormValues,
  changePasswordSchema,
  type UpdateProfileFormValues,
  updateProfileSchema,
} from '@/schemas/auth.schema';
import { type PreferencesFormValues, preferencesFormSchema } from '@/schemas/engagement.schema';

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Australia/Sydney',
];

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function SettingsPage() {
  const { user } = useAuth();
  const { data: prefs, isLoading, error, refetch } = useUserPreferencesQuery();
  const updateProfile = useUpdateProfile();
  const updatePrefs = useUpdateUserPreferencesMutation();
  const fetchVapidKey = useFetchVapidPublicKeyMutation();
  const registerPush = useRegisterPushSubscriptionMutation();
  const changePassword = useChangePassword();

  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [prefMessage, setPrefMessage] = useState<string | null>(null);
  const [prefError, setPrefError] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const [pwdMessage, setPwdMessage] = useState<string | null>(null);
  const [pwdError, setPwdError] = useState<string | null>(null);

  const profileForm = useForm<UpdateProfileFormValues>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      fullName: user?.fullName ?? '',
    },
  });

  const hydratedProfileRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const sig = `${user.id}:${user.fullName ?? ''}`;
    if (hydratedProfileRef.current === sig) return;
    hydratedProfileRef.current = sig;
    profileForm.reset({ fullName: user.fullName ?? '' });
  }, [user, profileForm]);

  const prefForm = useForm<PreferencesFormValues>({
    resolver: zodResolver(preferencesFormSchema),
    defaultValues: {
      timezone: DEFAULT_TIMEZONE,
      defaultReminderDays: DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
      followUpAfterApplyDays: DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
      noResponseDays: DEFAULT_REMINDER_SETTINGS.noResponseDays,
      inApp: true,
      email: false,
      browserPush: false,
    },
  });

  const pwdForm = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const hydratedPrefsRef = useRef<string | null>(null);

  useEffect(() => {
    if (!prefs) return;
    const signature = JSON.stringify(prefs);
    if (hydratedPrefsRef.current === signature) return;
    hydratedPrefsRef.current = signature;
    prefForm.reset({
      timezone: prefs.timezone || DEFAULT_TIMEZONE,
      defaultReminderDays: prefs.defaultReminderDays,
      followUpAfterApplyDays: prefs.notificationPreferences.followUpAfterApplyDays,
      noResponseDays: prefs.notificationPreferences.noResponseDays,
      inApp: prefs.notificationPreferences.inApp,
      email: prefs.notificationPreferences.email,
      browserPush: prefs.notificationPreferences.browserPush,
    });
  }, [prefs, prefForm]);

  const timezoneOptions =
    prefs?.timezone && !COMMON_TIMEZONES.includes(prefs.timezone)
      ? [prefs.timezone, ...COMMON_TIMEZONES]
      : COMMON_TIMEZONES;

  const onSavePreferences = async (values: PreferencesFormValues) => {
    setPrefMessage(null);
    setPrefError(null);
    try {
      await updatePrefs.mutateAsync({
        timezone: values.timezone,
        defaultReminderDays: values.followUpAfterApplyDays,
        notificationPreferences: {
          followUpAfterApplyDays: values.followUpAfterApplyDays,
          noResponseDays: values.noResponseDays,
          inApp: values.inApp,
          email: values.email,
          browserPush: values.browserPush,
        },
      });
      setPrefMessage('Preferences saved.');
    } catch (err) {
      setPrefError(err instanceof ApiClientError ? err.message : 'Unable to save preferences.');
    }
  };

  const handleEnableBrowserPush = async () => {
    setPushStatus(null);
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      !('serviceWorker' in navigator)
    ) {
      setPushStatus('Browser Web Push is not supported in this browser environment.');
      return;
    }
    try {
      const { publicKey } = await fetchVapidKey.mutateAsync();
      if (!publicKey) {
        setPushStatus(
          'VAPID_PUBLIC_KEY is not configured on the API server yet. In-app & email remain available.',
        );
        return;
      }
      const permission = await window.Notification.requestPermission();
      if (permission !== 'granted') {
        setPushStatus('Browser notification permission was not granted.');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      const json = sub.toJSON();
      const endpoint = sub.endpoint;
      const p256dh = json.keys?.p256dh ?? '';
      const auth = json.keys?.auth ?? '';
      if (!endpoint || !p256dh || !auth) {
        setPushStatus('Browser did not return valid Web Push keys.');
        return;
      }
      await registerPush.mutateAsync({ endpoint, publicKey: p256dh, authKey: auth });
      prefForm.setValue('browserPush', true);
      setPushStatus('Browser push subscription registered.');
    } catch (err) {
      setPushStatus(
        err instanceof ApiClientError ? err.message : 'Failed to enable browser notifications.',
      );
    }
  };

  const onSubmitProfile = async (values: UpdateProfileFormValues) => {
    setProfileMessage(null);
    setProfileError(null);
    try {
      await updateProfile.mutateAsync({ fullName: values.fullName.trim() });
      setProfileMessage('Profile updated.');
    } catch (err) {
      setProfileError(err instanceof ApiClientError ? err.message : 'Unable to update profile.');
    }
  };

  const onSubmitPassword = async (values: ChangePasswordFormValues) => {
    setPwdMessage(null);
    setPwdError(null);
    try {
      await changePassword.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      pwdForm.reset();
      setPwdMessage('Password updated successfully.');
    } catch (err) {
      setPwdError(err instanceof ApiClientError ? err.message : 'Unable to change password.');
    }
  };

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (error) {
    return (
      <ErrorState
        message="Unable to load settings."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure profile details, timezone, reminder schedules, notification channels, and
          security.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
            Profile
          </CardTitle>
          <CardDescription>
            Display name used in your workspace sidebar and avatar initials.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={profileForm.handleSubmit(onSubmitProfile)}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium" htmlFor="prof-fullname">
                Full Name
              </label>
              <Input
                id="prof-fullname"
                placeholder="John Doe"
                {...profileForm.register('fullName')}
              />
              {profileForm.formState.errors.fullName && (
                <p className="mt-1 text-xs text-destructive-text">
                  {profileForm.formState.errors.fullName.message}
                </p>
              )}
            </div>
            <Button type="submit" disabled={updateProfile.isPending}>
              {updateProfile.isPending ? 'Saving...' : 'Save Profile'}
            </Button>
          </form>
          {profileError && <p className="mt-2 text-xs text-destructive-text">{profileError}</p>}
          {profileMessage && (
            <div className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{profileMessage}</span>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Timezone & Reminder Preferences</CardTitle>
            <CardDescription>
              Timestamps are stored in UTC and displayed in your selected timezone.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={prefForm.handleSubmit(onSavePreferences)} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="pref-tz">
                  Display Timezone
                </label>
                <select
                  id="pref-tz"
                  {...prefForm.register('timezone')}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
                {prefForm.formState.errors.timezone && (
                  <p className="mt-1 text-xs text-destructive-text">
                    {prefForm.formState.errors.timezone.message}
                  </p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium" htmlFor="pref-followup">
                    Follow-up after apply (days)
                  </label>
                  <Input
                    id="pref-followup"
                    type="number"
                    min={1}
                    max={90}
                    {...prefForm.register('followUpAfterApplyDays', { valueAsNumber: true })}
                  />
                  {prefForm.formState.errors.followUpAfterApplyDays && (
                    <p className="mt-1 text-xs text-destructive-text">
                      {prefForm.formState.errors.followUpAfterApplyDays.message}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium" htmlFor="pref-noresp">
                    No-response alert (days)
                  </label>
                  <Input
                    id="pref-noresp"
                    type="number"
                    min={1}
                    max={180}
                    {...prefForm.register('noResponseDays', { valueAsNumber: true })}
                  />
                  {prefForm.formState.errors.noResponseDays && (
                    <p className="mt-1 text-xs text-destructive-text">
                      {prefForm.formState.errors.noResponseDays.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2 rounded-md border p-3">
                <p className="text-xs font-semibold">Notification Channels</p>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" {...prefForm.register('inApp')} />
                  <span>In-app notifications</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" {...prefForm.register('email')} />
                  <span>Email notifications (SMTP when configured)</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" {...prefForm.register('browserPush')} />
                  <span>Browser push notifications</span>
                </label>

                <div className="pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void handleEnableBrowserPush();
                    }}
                  >
                    <BellRing className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                    Register This Browser for Push
                  </Button>
                  {pushStatus && (
                    <p className="mt-1.5 text-xs text-muted-foreground">{pushStatus}</p>
                  )}
                </div>
              </div>

              {prefError && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text">
                  {prefError}
                </div>
              )}
              {prefMessage && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{prefMessage}</span>
                </div>
              )}

              <Button type="submit" disabled={updatePrefs.isPending}>
                {updatePrefs.isPending ? 'Saving...' : 'Save Preferences'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Account Security
            </CardTitle>
            <CardDescription>
              Changing your password invalidates all existing refresh sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={pwdForm.handleSubmit(onSubmitPassword)} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="sec-cur-pwd">
                  Current Password
                </label>
                <Input
                  id="sec-cur-pwd"
                  type="password"
                  autoComplete="current-password"
                  {...pwdForm.register('currentPassword')}
                />
                {pwdForm.formState.errors.currentPassword && (
                  <p className="mt-1 text-xs text-destructive-text">
                    {pwdForm.formState.errors.currentPassword.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="sec-new-pwd">
                  New Password
                </label>
                <Input
                  id="sec-new-pwd"
                  type="password"
                  autoComplete="new-password"
                  {...pwdForm.register('newPassword')}
                />
                {pwdForm.formState.errors.newPassword && (
                  <p className="mt-1 text-xs text-destructive-text">
                    {pwdForm.formState.errors.newPassword.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="sec-confirm-pwd">
                  Confirm New Password
                </label>
                <Input
                  id="sec-confirm-pwd"
                  type="password"
                  autoComplete="new-password"
                  {...pwdForm.register('confirmPassword')}
                />
                {pwdForm.formState.errors.confirmPassword && (
                  <p className="mt-1 text-xs text-destructive-text">
                    {pwdForm.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>

              {pwdError && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text">
                  {pwdError}
                </div>
              )}
              {pwdMessage && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pwdMessage}</span>
                </div>
              )}

              <Button type="submit" disabled={changePassword.isPending}>
                {changePassword.isPending ? 'Updating...' : 'Update Password'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
