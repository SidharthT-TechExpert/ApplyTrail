import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { ApplyTrailLogo } from '@/components/shared/ApplyTrailLogo';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AuthShowcasePanel } from '@/features/auth/AuthShowcasePanel';
import { useAuthConfig, useRegister } from '@/hooks/use-auth';
import { ApiClientError } from '@/lib/api-client';
import { type RegisterFormValues, registerSchema } from '@/schemas/auth.schema';

export function RegisterPage() {
  const navigate = useNavigate();
  const authConfig = useAuthConfig();
  const registerMutation = useRegister();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (values: RegisterFormValues) => {
    try {
      const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await registerMutation.mutateAsync({
        fullName: values.fullName?.trim() || undefined,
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
    <div className="relative flex min-h-screen flex-col bg-gradient-to-br from-[#F4F3FF] via-background to-[#EEF2FF] text-foreground dark:from-background dark:via-background dark:to-[#131629]">
      <div className="flex items-center justify-end px-4 pt-4 md:px-8">
        <ThemeToggle />
      </div>

      <main className="flex flex-1 items-center justify-center px-4 py-6">
        <Card className="grid w-full max-w-4xl overflow-hidden rounded-2xl border shadow-xl md:grid-cols-2">
          <AuthShowcasePanel mode="register" />

          <div className="flex flex-col justify-center bg-card p-6 sm:p-10">
            <div className="mb-6">
              <ApplyTrailLogo size="md" />
              <h1 className="mt-5 text-2xl font-bold tracking-tight">Create your account</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Get started with ApplyTrail — track, organize, and grow your job opportunities.
              </p>
            </div>

            {authConfig.isLoading ? (
              <p className="py-6 text-sm text-muted-foreground">Checking registration status...</p>
            ) : isRegistrationDisabled ? (
              <div className="space-y-4">
                <div
                  role="alert"
                  className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground"
                >
                  Public account registration is currently disabled by the platform administrator.
                </div>
                <Link
                  to="/login"
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Back to sign in
                </Link>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(onSubmit)(e)}
                className="space-y-3.5"
                noValidate
              >
                {errorMessage && (
                  <div
                    role="alert"
                    className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive-text"
                  >
                    {errorMessage}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="register-full-name"
                    className="mb-1 block text-xs font-medium text-foreground"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="register-full-name"
                      type="text"
                      autoComplete="name"
                      placeholder="John Doe"
                      className="h-10 rounded-lg pl-9"
                      aria-invalid={Boolean(errors.fullName)}
                      aria-describedby={errors.fullName ? 'register-fullname-error' : undefined}
                      {...register('fullName')}
                    />
                  </div>
                  {errors.fullName && (
                    <p id="register-fullname-error" className="mt-1 text-xs text-destructive-text">
                      {errors.fullName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="register-email"
                    className="mb-1 block text-xs font-medium text-foreground"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="register-email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="h-10 rounded-lg pl-9"
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? 'register-email-error' : undefined}
                      {...register('email')}
                    />
                  </div>
                  {errors.email && (
                    <p id="register-email-error" className="mt-1 text-xs text-destructive-text">
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="register-password"
                    className="mb-1 block text-xs font-medium text-foreground"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="register-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Minimum 12 characters"
                      className="h-10 rounded-lg pl-9 pr-10"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={errors.password ? 'register-password-error' : undefined}
                      {...register('password')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p id="register-password-error" className="mt-1 text-xs text-destructive-text">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="register-confirm-password"
                    className="mb-1 block text-xs font-medium text-foreground"
                  >
                    Confirm password
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      id="register-confirm-password"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Re-enter password"
                      className="h-10 rounded-lg pl-9 pr-10"
                      aria-invalid={Boolean(errors.confirmPassword)}
                      aria-describedby={
                        errors.confirmPassword ? 'register-confirm-password-error' : undefined
                      }
                      {...register('confirmPassword')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {showConfirm ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p
                      id="register-confirm-password-error"
                      className="mt-1 text-xs text-destructive-text"
                    >
                      {errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  className="h-10 w-full rounded-lg font-medium shadow-sm"
                  disabled={registerMutation.isPending}
                >
                  {registerMutation.isPending ? 'Creating account...' : 'Create Account'}
                </Button>

                <p className="pt-1 text-center text-xs text-muted-foreground">
                  Already have an account?{' '}
                  <Link
                    to="/login"
                    className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Sign in
                  </Link>
                </p>
              </form>
            )}
          </div>
        </Card>
      </main>
    </div>
  );
}
