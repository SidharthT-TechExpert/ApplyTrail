import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Lock, Mail, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApplyTrailLogo } from '@/components/shared/ApplyTrailLogo';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AuthShowcasePanel } from '@/features/auth/AuthShowcasePanel';
import { useAuthConfig, useLogin } from '@/hooks/use-auth';
import { ApiClientError } from '@/lib/api-client';
import { type LoginFormValues, loginSchema } from '@/schemas/auth.schema';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const authConfig = useAuthConfig();
  const loginMutation = useLogin();
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const forgotTriggerRef = useRef<HTMLButtonElement>(null);
  const forgotCloseRef = useRef<HTMLButtonElement>(null);
  const forgotOkRef = useRef<HTMLButtonElement>(null);
  const wasForgotOpenRef = useRef(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: true },
  });

  useEffect(() => {
    if (forgotOpen) {
      wasForgotOpenRef.current = true;
      forgotCloseRef.current?.focus();
    } else if (wasForgotOpenRef.current) {
      wasForgotOpenRef.current = false;
      forgotTriggerRef.current?.focus();
    }
  }, [forgotOpen]);

  useEffect(() => {
    if (!forgotOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setForgotOpen(false);
        return;
      }
      if (e.key === 'Tab') {
        const first = forgotCloseRef.current;
        const last = forgotOkRef.current;
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [forgotOpen]);

  const fromLocation = (
    location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null
  )?.from;
  const redirectTo = fromLocation?.pathname
    ? `${fromLocation.pathname}${fromLocation.search ?? ''}${fromLocation.hash ?? ''}`
    : '/';

  const onSubmit = async (values: LoginFormValues) => {
    try {
      await loginMutation.mutateAsync({
        email: values.email,
        password: values.password,
        rememberMe: values.rememberMe ?? true,
      });
      navigate(redirectTo, { replace: true });
    } catch {
      // Error surfaced via loginMutation.error
    }
  };

  const errorMessage =
    loginMutation.error instanceof ApiClientError
      ? loginMutation.error.message
      : loginMutation.error
        ? 'Unable to sign in. Please try again.'
        : null;

  return (
    <div className="relative flex min-h-screen flex-col bg-gradient-to-br from-[#F4F3FF] via-background to-[#EEF2FF] text-foreground dark:from-background dark:via-background dark:to-[#131629]">
      <div className="flex items-center justify-end px-4 pt-4 md:px-8">
        <ThemeToggle />
      </div>

      <main className="flex flex-1 items-center justify-center px-4 py-6">
        <Card className="grid w-full max-w-4xl overflow-hidden rounded-2xl border shadow-xl md:grid-cols-2">
          <AuthShowcasePanel mode="login" />

          <div className="flex flex-col justify-center bg-card p-6 sm:p-10">
            <div className="mb-6">
              <ApplyTrailLogo size="md" />
              <h1 className="mt-5 text-2xl font-bold tracking-tight">Welcome back</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Sign in to your ApplyTrail account
              </p>
            </div>

            <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4" noValidate>
              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive-text"
                >
                  {errorMessage}
                </div>
              )}

              <div>
                <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-foreground">
                  Email address
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="pl-9"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                    {...register('email')}
                  />
                </div>
                {errors.email && (
                  <p id="email-error" className="mt-1 text-xs text-destructive-text">
                    {errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-medium text-foreground"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pl-9 pr-10"
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? 'password-error' : undefined}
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
                  <p id="password-error" className="mt-1 text-xs text-destructive-text">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded border-input text-primary focus:ring-ring"
                    {...register('rememberMe')}
                  />
                  <span>Remember me</span>
                </label>
                <button
                  ref={forgotTriggerRef}
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Forgot password?
                </button>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full font-medium shadow-sm"
                disabled={loginMutation.isPending}
              >
                {loginMutation.isPending ? 'Signing in...' : 'Sign In'}
              </Button>

              {authConfig.data?.publicRegistrationEnabled === true && (
                <p className="pt-1 text-center text-xs text-muted-foreground">
                  Don&apos;t have an account?{' '}
                  <Link
                    to="/register"
                    className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Sign up
                  </Link>
                </p>
              )}
            </form>
          </div>
        </Card>
      </main>

      {forgotOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <Card className="w-full max-w-md rounded-t-2xl p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="forgot-password-title" className="text-base font-semibold">
                  Password Recovery Help
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Self-service email password reset tokens are not enabled on this deployment.
                </p>
              </div>
              <Button
                ref={forgotCloseRef}
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close password recovery dialog"
                onClick={() => setForgotOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              If you are signed in on another device, update your password under{' '}
              <span className="font-medium text-foreground">Settings → Security</span>. Workspace
              administrators can also verify bootstrap credentials in the server{' '}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">.env</code> file or seed
              script.
            </p>
            <div className="mt-5 flex justify-end">
              <Button ref={forgotOkRef} type="button" onClick={() => setForgotOpen(false)}>
                Got it
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
