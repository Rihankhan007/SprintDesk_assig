import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Badge, Button, Checkbox, Icon, Input } from '@/components/ui';
import { env } from '@/lib/env';
import { PasswordStrength } from './components/PasswordStrength';
import { useAuthStore } from './store';

/** Public demo account documented by DummyJSON. */
const DEMO_IDENTIFIER = 'emilys';
const DEMO_PASSWORD = 'emilyspass';

interface FieldErrors {
  identifier?: string;
  password?: string;
}

const HIGHLIGHTS = [
  { icon: 'board', text: 'Drag-and-drop Kanban board with keyboard support' },
  { icon: 'analytics', text: 'Live sprint analytics derived from board data' },
  { icon: 'bell', text: 'Polled notifications that pause on hidden tabs' },
] as const;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();

  const login = useAuthStore((state) => state.login);
  const isSubmitting = useAuthStore((state) => state.isSubmitting);
  const serverError = useAuthStore((state) => state.error);
  const clearError = useAuthStore((state) => state.clearError);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  // A stale "session expired" banner should not greet the next visitor.
  useEffect(() => () => clearError(), [clearError]);

  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const nextErrors: FieldErrors = {};
    if (identifier.trim().length === 0) nextErrors.identifier = 'Enter your email or username.';
    if (password.length === 0) nextErrors.password = 'Enter your password.';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const success = await login({ identifier, password, rememberMe });
    if (success) navigate(redirectTo, { replace: true });
  };

  const fillDemoCredentials = () => {
    setIdentifier(DEMO_IDENTIFIER);
    setPassword(DEMO_PASSWORD);
    setErrors({});
    clearError();
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* Marketing panel — hidden on small screens where it would push the form
          below the fold. */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-brand-600 p-10 text-white lg:flex">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-black/10 blur-3xl"
          aria-hidden="true"
        />

        <span className="relative flex items-center gap-2 text-sm font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15">
            <Icon name="layers" className="text-lg" />
          </span>
          SprintDesk
        </span>

        <div className="relative">
          <h2 className="max-w-sm text-3xl font-semibold leading-tight tracking-tight">
            Everything your sprint needs, on one board.
          </h2>

          <ul className="mt-8 flex flex-col gap-3">
            {HIGHLIGHTS.map((item) => (
              <li key={item.text} className="flex items-center gap-3 text-sm text-white/90">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <Icon name={item.icon} className="text-base" />
                </span>
                {item.text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/70">
          Authenticated by DummyJSON · sprint data from JSONPlaceholder
        </p>
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="lg:hidden">
            <span className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
                <Icon name="layers" className="text-lg" />
              </span>
              <span className="text-sm font-semibold text-fg">SprintDesk</span>
            </span>
          </div>

          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-fg lg:mt-0">
            Sign in to your workspace
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            Use the demo account below, or any DummyJSON user.
          </p>

          {serverError ? (
            <p
              className="mt-5 flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger"
              role="alert"
            >
              <Icon name="alert" className="mt-0.5 text-base" />
              {serverError}
            </p>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4" noValidate>
            <Input
              label="Email or username"
              // DummyJSON authenticates on username, so an email is accepted and
              // reduced to its local part rather than silently failing.
              hint="DummyJSON authenticates on username — an email is reduced to the part before @."
              autoComplete="username"
              leadingIcon="user"
              required
              value={identifier}
              error={errors.identifier}
              onChange={(event) => setIdentifier(event.target.value)}
            />

            <div className="flex flex-col gap-2">
              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                leadingIcon="lock"
                revealable
                required
                value={password}
                error={errors.password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <PasswordStrength password={password} />
            </div>

            <Checkbox
              label="Remember me"
              hint={`Keeps you signed in for ${env.rememberMeRefreshTokenDays} days on this device.`}
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
            />

            <Button type="submit" size="lg" fullWidth isLoading={isSubmitting} loadingText="Signing in">
              {isSubmitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <div className="mt-6 rounded-card border border-border bg-surface p-3">
            <p className="flex items-center gap-2 text-xs font-medium text-fg">
              <Badge tone="brand">Demo</Badge>
              {DEMO_IDENTIFIER} / {DEMO_PASSWORD}
            </p>
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              className="mt-2"
              onClick={fillDemoCredentials}
            >
              Use demo credentials
            </Button>
          </div>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-fg-subtle">
            Access tokens are held in memory and expire after {env.accessTokenMins} minute
            {env.accessTokenMins === 1 ? '' : 's'} to exercise the silent-refresh flow.
          </p>
        </div>
      </section>
    </div>
  );
}
