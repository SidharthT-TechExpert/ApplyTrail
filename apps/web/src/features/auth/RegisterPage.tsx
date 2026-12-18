import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuthConfig, useRegister } from '@/hooks/use-auth';
import { ApiClientError } from '@/lib/api-client';
import { type RegisterFormValues, registerSchema } from '@/schemas/auth.schema';

export function RegisterPage() {
  const navigate = useNavigate();
  const authConfig = useAuthConfig();
  const registerMutation = useRegister();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    try {
      const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await registerMutation.mutateAsync({
        email: values.email,
        password: values.password,
        timezone: browserTz || undefined,
      });
      navigate('/', { replace: true });
    } catch {
      // Error surfaced via registerMutation.error
    }
  };

  const errorMessage =
    registerMutation.error instanceof ApiClientError
      ? registerMutation.error.message
      : registerMutation.error
        ? 'Unable to create account. Please try again.'
        : null;

  const isRegistrationDisabled =
    !authConfig.isLoading && authConfig.data?.publicRegistrationEnabled !== true;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex h-14 items-center justify-between border-b bg-card px-4 md:px-6">
        <span className="text-base font-semibold tracking-tight">JobTrack</span>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle as="h1" className="text-xl">
              Create your JobTrack account
            </CardTitle>
            <CardDescription>
              Start tracking applications, interviews, follow-ups, and job-search analytics.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {authConfig.isLoading ? (
              <p className="py-4 text-sm text-muted-foreground">Checking registration status...</p>
            ) : isRegistrationDisabled ? (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground"
                >
                  Public account registration is currently disabled by the platform administrator.
                </div>
                <Link
                  to="/login"
                  className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Back to sign in
                </Link>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(onSubmit)(e)}
                className="space-y-4"
                noValidate
              >
                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive-text"
                  >
                    {errorMessage}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="register-email" className="text-sm font-medium">
                    Email address
                  </label>
                  <Input
                    id="register-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'register-email-error' : undefined}
                    {...register('email')}
                  />
                  {errors.email && (
                    <p id="register-email-error" className="text-xs text-destructive-text">
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-password" className="text-sm font-medium">
                    Password
                  </label>
                  <Input
                    id="register-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Minimum 12 characters"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? 'register-password-error' : undefined}
                    {...register('password')}
                  />
                  {errors.password && (
                    <p id="register-password-error" className="text-xs text-destructive-text">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="register-confirm-password" className="text-sm font-medium">
                    Confirm password
                  </label>
                  <Input
                    id="register-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    aria-invalid={Boolean(errors.confirmPassword)}
                    aria-describedby={
                      errors.confirmPassword ? 'register-confirm-password-error' : undefined
                    }
                    {...register('confirmPassword')}
                  />
                  {errors.confirmPassword && (
                    <p
                      id="register-confirm-password-error"
                      className="text-xs text-destructive-text"
                    >
                      {errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
                  {registerMutation.isPending ? 'Creating account...' : 'Create account'}
                </Button>

                <p className="text-center text-xs text-muted-foreground">
                  Already have an account?{' '}
                  <Link
                    to="/login"
                    className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Sign in
                  </Link>
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
