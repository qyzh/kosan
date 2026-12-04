'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Loader2, LockKeyhole } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/components/providers/auth-provider';
import { APPWRITE_CONFIG } from '@/lib/appwrite';
import { parseAppError, type AppErrorInfo } from '@/lib/errors';
import { loginSchema } from '@/lib/schemas';
import { FormErrorAlert } from '@/components/shared/form-error-alert';
import { SketchIllustration } from '@/components/shared/sketch-illustration';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function LoginPage() {
  const router = useRouter();
  const { status, login } = useAuth();
  const [identifier, setIdentifier] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<{
    identifier?: string;
    password?: string;
  }>({});
  const [formError, setFormError] = React.useState<AppErrorInfo | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (status === 'authorized' || status === 'staff') {
      router.replace('/');
    } else if (status === 'tenant' || status === 'unlinked') {
      router.replace('/portal');
    }
  }, [status, router]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      const nextErrors: { identifier?: string; password?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === 'identifier' && !nextErrors.identifier) {
          nextErrors.identifier = issue.message;
        }
        if (key === 'password' && !nextErrors.password) {
          nextErrors.password = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const nextStatus = await login(parsed.data.identifier, parsed.data.password);
      if (nextStatus === 'authorized') {
        toast.success('Signed in to Kosan Desk.');
        router.replace('/');
      } else if (nextStatus === 'staff') {
        toast.success('Signed in as Penjaga Kos.');
        router.replace('/');
      } else if (nextStatus === 'tenant') {
        toast.success('Signed in to Resident Portal.');
        router.replace('/portal');
      } else if (nextStatus === 'unlinked') {
        router.replace('/portal');
      }
    } catch (error) {
      setFormError(
        parseAppError(error, {
          context: 'auth',
          fallback: 'Invalid credentials. Please check your Email/User ID and password.',
        })
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="kos-page-enter flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center">
          <SketchIllustration
            name="doorway-key"
            alt="Graphite sketch of a boarding-house doorway with potted fern and room keys"
            size="lg"
          />
          <div className="mb-2 mt-1 flex size-9 items-center justify-center rounded-lg border border-foreground bg-card text-foreground">
            <Building2 className="size-4" />
          </div>
          <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground">
            Kosan Desk
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in with your Email or User ID (<span className="font-mono">handle#123</span>)
          </p>
        </div>

        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="font-serif text-xl font-medium">Sign In</CardTitle>
            <CardDescription>
              Members of <span className="font-mono text-xs text-foreground">{APPWRITE_CONFIG.adminTeamId}</span>{' '}
              open the Admin Dashboard; linked residents open the Tenant Portal.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {status === 'misconfigured' ? (
              <div className="rounded-lg border border-dashed border-foreground kos-hatch-subtle p-3 text-xs text-foreground">
                Missing <code className="font-mono">NEXT_PUBLIC_APPWRITE_ENDPOINT</code> or{' '}
                <code className="font-mono">NEXT_PUBLIC_APPWRITE_PROJECT_ID</code>. Update{' '}
                <code className="font-mono">.env</code> and restart the server.
              </div>
            ) : null}

            <FormErrorAlert error={formError} />

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="login-identifier">Email or User ID</Label>
                <Input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="admin@kosan.local or budi#482"
                  aria-invalid={Boolean(fieldErrors.identifier)}
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (fieldErrors.identifier) {
                      setFieldErrors((prev) => ({ ...prev, identifier: undefined }));
                    }
                  }}
                  disabled={submitting || status === 'misconfigured'}
                />
                {fieldErrors.identifier ? (
                  <p className="text-xs text-destructive">{fieldErrors.identifier}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="login-password">Password</Label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  aria-invalid={Boolean(fieldErrors.password)}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: undefined }));
                    }
                  }}
                  disabled={submitting || status === 'misconfigured'}
                />
                {fieldErrors.password ? (
                  <p className="text-xs text-destructive">{fieldErrors.password}</p>
                ) : null}
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={submitting || status === 'loading' || status === 'misconfigured'}
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    <LockKeyhole className="size-4" />
                    Sign in
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          Powered by Appwrite Cloud TablesDB · Free plan compliant
        </p>
      </div>
    </div>
  );
}
