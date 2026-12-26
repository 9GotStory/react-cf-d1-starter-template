# Sign-in with Google in the app

Give the app its own **Sign in with Google** button. The Worker runs Google's sign-in flow, checks the account against a list of allowed emails, and keeps the session in a signed cookie.

You own this code and its security. When Cloudflare Access fits, prefer [Access with Google](./cloudflare-access.md#sign-in-with-google): it offers the same Google accounts without sign-in code. [Compare the options](./README.md#choose-a-sign-in-option) first.

## 1. Create a Google OAuth client for each environment

In the [Google Cloud console](https://console.cloud.google.com/), configure the OAuth consent screen, then create an OAuth client ID of type **Web application**. Create one for Staging and one for Production, each with a single authorized redirect URI:

```text
https://<your-worker-address>/api/auth/google/callback
```

The Worker requests only the `openid` and `email` scopes.

## 2. Declare the settings in `cloudflare.config.ts`

```ts
function worker(
  name: string,
  appEnv: string,
  database: { name: string; id: string },
  googleClientId = '',
) {
  return {
    worker: {
      // ...existing settings
      env: {
        APP_ENV: bindings.text(appEnv),
        DB: bindings.d1(database),
        GOOGLE_CLIENT_ID: bindings.text(googleClientId),
        GOOGLE_CLIENT_SECRET: bindings.secret(),
        SESSION_SECRET: bindings.secret(),
        ALLOWED_EMAILS: bindings.secret(),
      },
    },
  };
}
```

Pass each environment's client ID as the fourth argument in the `staging` and `prod` cases. The local case needs none.

Set the three secrets on each deployed Worker before you deploy this code. In the Cloudflare dashboard, open **Workers & Pages** > your Worker > **Settings** > **Variables and Secrets** and add each one with the type **Secret**:

| Secret                 | Value                                                                            |
| ---------------------- | -------------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_SECRET` | The secret of that environment's OAuth client                                    |
| `SESSION_SECRET`       | A random value of its own per environment, for example `openssl rand -base64 32` |
| `ALLOWED_EMAILS`       | Comma-separated emails, for example `first@gmail.com,second@gmail.com`           |

`ALLOWED_EMAILS` is a secret so that personal emails stay out of the repository. An empty list lets nobody in.

## 3. Add the sign-in routes to the Worker

```bash
pnpm add jose
```

Create `src/worker/auth/google.ts`:

```ts
import { Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { base64url, createRemoteJWKSet, jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';

interface AuthEnv {
  Bindings: Cloudflare.Env;
  Variables: { userEmail: string };
}

const LOGIN_COOKIE = 'google-login';
const LOGIN_SECONDS = 10 * 60;
const SESSION_COOKIE = 'session';
const SESSION_SECONDS = 8 * 60 * 60;
const SESSION_ISSUER = 'app-session';

// The `__Host-` prefix stops other hosts from setting these cookies. Lax still sends them when Google redirects back.
const cookieOptions = {
  prefix: 'host',
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'Lax',
} as const;

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

const tokenResponseSchema = z.object({ id_token: z.string() });
const googleClaimsSchema = z.object({
  sub: z.string().min(1),
  email: z.string().min(1),
  email_verified: z.literal(true),
  hd: z.string().optional(),
});
const sessionClaimsSchema = z.object({ email: z.string().min(1) });

const randomToken = () => base64url.encode(crypto.getRandomValues(new Uint8Array(32)));

function sessionKey(env: Cloudflare.Env): Uint8Array {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters');
  }
  return new TextEncoder().encode(env.SESSION_SECRET);
}

function isAllowed(env: Cloudflare.Env, email: string): boolean {
  return (env.ALLOWED_EMAILS ?? '')
    .split(',')
    .map((allowed) => allowed.trim().toLowerCase())
    .includes(email.toLowerCase());
}

const redirectUri = (requestUrl: string) =>
  new URL('/api/auth/google/callback', requestUrl).toString();

async function verifyGoogleSignIn(
  env: Cloudflare.Env,
  code: string,
  verifier: string,
  uri: string,
) {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: uri,
    }),
  });
  if (!response.ok) {
    throw new Error(`Google token endpoint returned ${response.status}`);
  }

  const { id_token } = tokenResponseSchema.parse(await response.json());
  const { payload } = await jwtVerify(id_token, googleKeys, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: env.GOOGLE_CLIENT_ID,
    algorithms: ['RS256'],
    requiredClaims: ['exp'],
  });
  return googleClaimsSchema.parse(payload);
}

export const requireSession = createMiddleware<AuthEnv>(async (c, next) => {
  // Google sign-in does not run in local development, so use a fixed identity there.
  if (c.env.APP_ENV === 'local') {
    c.set('userEmail', 'dev@example.com');
    return next();
  }

  const unauthenticated = () =>
    c.json({ error: { code: 'UNAUTHENTICATED', message: 'Sign-in required' } }, 401);

  const token = getCookie(c, SESSION_COOKIE, 'host');
  if (!token) {
    return unauthenticated();
  }

  const key = sessionKey(c.env);
  let email: string;
  try {
    const { payload } = await jwtVerify(token, key, {
      issuer: SESSION_ISSUER,
      audience: c.env.APP_ENV,
      algorithms: ['HS256'],
      requiredClaims: ['exp'],
    });
    email = sessionClaimsSchema.parse(payload).email;
  } catch {
    return unauthenticated();
  }

  // Checked on every request, so removing an email ends that person's access at once.
  if (!isAllowed(c.env, email)) {
    return unauthenticated();
  }

  c.set('userEmail', email);
  return next();
});

export const authRoutes = new Hono<AuthEnv>()
  .get('/google/login', async (c) => {
    const state = randomToken();
    const verifier = randomToken();
    const challenge = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));

    setCookie(c, LOGIN_COOKIE, `${state}.${verifier}`, { ...cookieOptions, maxAge: LOGIN_SECONDS });

    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search = new URLSearchParams({
      client_id: c.env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri(c.req.url),
      response_type: 'code',
      scope: 'openid email',
      state,
      code_challenge: base64url.encode(new Uint8Array(challenge)),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return c.redirect(url.toString());
  })
  .get('/google/callback', async (c) => {
    const [state, verifier] = (getCookie(c, LOGIN_COOKIE, 'host') ?? '').split('.');
    deleteCookie(c, LOGIN_COOKIE, cookieOptions);

    const code = c.req.query('code');
    if (!code || !state || !verifier || c.req.query('state') !== state) {
      return c.redirect('/?signInError=failed');
    }

    let claims: z.infer<typeof googleClaimsSchema>;
    try {
      claims = await verifyGoogleSignIn(c.env, code, verifier, redirectUri(c.req.url));
    } catch (error) {
      console.error('Google sign-in failed', error);
      return c.redirect('/?signInError=failed');
    }

    // Google vouches for the current owner of an email only for Gmail and Workspace (`hd`) accounts.
    const ownsEmail = claims.email.toLowerCase().endsWith('@gmail.com') || Boolean(claims.hd);
    if (!ownsEmail || !isAllowed(c.env, claims.email)) {
      console.warn({ event: 'sign_in_denied', googleSub: claims.sub });
      return c.redirect('/?signInError=not-allowed');
    }

    const session = await new SignJWT({ email: claims.email })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(claims.sub)
      .setIssuer(SESSION_ISSUER)
      .setAudience(c.env.APP_ENV)
      .setIssuedAt()
      .setExpirationTime(`${SESSION_SECONDS}s`)
      .sign(sessionKey(c.env));
    setCookie(c, SESSION_COOKIE, session, { ...cookieOptions, maxAge: SESSION_SECONDS });

    console.log({ event: 'sign_in', googleSub: claims.sub });
    return c.redirect('/');
  })
  .get('/session', requireSession, (c) => c.json({ email: c.get('userEmail') }))
  .post('/logout', (c) => {
    deleteCookie(c, SESSION_COOKIE, cookieOptions);
    return c.redirect('/', 303);
  });
```

Apply it in `src/worker/app.ts`. Add `Variables` to both `Hono` type parameters so routes can read the signed-in user with `c.get('userEmail')`, and mount the routes first in the `apiRoutes` chain:

```ts
import { except } from 'hono/combine';
import { authRoutes, requireSession } from './auth/google';

type WorkerVariables = { userEmail: string };

const baseApp = new Hono<{ Bindings: WorkerBindings; Variables: WorkerVariables }>();

// After secureHeaders() and bodyLimit():
baseApp.use('/api/*', except(['/api/health', '/api/auth/*'], requireSession));

const apiRoutes = new Hono<{ Bindings: WorkerBindings; Variables: WorkerVariables }>().route(
  '/auth',
  authRoutes,
);
// ...existing routes
```

## 4. Add the sign-in screen to the client

Create `src/shared/schemas/session.ts`:

```ts
import { z } from 'zod';

export const sessionSchema = z.object({ email: z.string() });

export type Session = z.infer<typeof sessionSchema>;
```

Create `src/client/features/auth/queries.ts`:

```ts
import { sessionSchema, type Session } from '@shared/schemas/session';
import { queryOptions } from '@tanstack/react-query';
import { apiClient, parseApiError, parseApiResponse } from '@/lib/api';

export const sessionQueryOptions = queryOptions({
  queryKey: ['session'] as const,
  // `null` means signed out.
  queryFn: async (): Promise<Session | null> => {
    const response = await apiClient.api.auth.session.$get();
    if (response.status === 401) {
      return null;
    }
    if (!response.ok) {
      throw new Error(await parseApiError(response));
    }
    return parseApiResponse(sessionSchema, await response.json());
  },
});
```

Create `src/client/features/auth/session-gate.tsx`:

```tsx
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { sessionQueryOptions } from './queries';

export function SessionGate({ children }: { children: ReactNode }) {
  const session = useQuery(sessionQueryOptions);
  const [searchParams] = useSearchParams();
  const signInError = searchParams.get('signInError');

  if (session.isPending) {
    return <p className="p-8 text-sm text-muted-foreground">Checking sign-in...</p>;
  }

  if (session.data === undefined) {
    return (
      <p role="alert" className="p-8 text-sm text-destructive">
        Sign-in check failed: {session.error?.message}
      </p>
    );
  }

  if (session.data === null) {
    return (
      <main className="mx-auto max-w-md px-4 py-16">
        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>Use a Google account that has access to this app.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {signInError && (
              <p role="alert" className="text-sm text-destructive">
                {signInError === 'not-allowed'
                  ? 'This Google account does not have access.'
                  : 'Sign-in failed. Please try again.'}
              </p>
            )}
            <Button asChild>
              <a href="/api/auth/google/login">Sign in with Google</a>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <>
      <form
        method="post"
        action="/api/auth/logout"
        className="mx-auto flex max-w-3xl items-center justify-end gap-3 px-4 py-2 text-sm"
      >
        <span className="text-muted-foreground">{session.data.email}</span>
        <Button type="submit" variant="outline" size="sm">
          Sign out
        </Button>
      </form>
      {children}
    </>
  );
}
```

Wrap `<App />` with it in `src/client/main.tsx`:

```tsx
<BrowserRouter>
  <SessionGate>
    <App />
  </SessionGate>
</BrowserRouter>
```

## 5. Test it

Create `src/worker/auth/google.test.ts`. It stands in for Google, so it runs offline:

```ts
import { env } from 'cloudflare:workers';
import { base64url, exportJWK, generateKeyPair, SignJWT, type JWTPayload } from 'jose';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { app } from '../app';

const origin = 'https://app.example.com';
const stagingEnv: Cloudflare.Env = {
  ...env,
  APP_ENV: 'staging',
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'client-secret',
  SESSION_SECRET: 'x'.repeat(32),
  ALLOWED_EMAILS: 'Allowed@gmail.com, staff@example.com',
};

let googleKey: CryptoKey;
let otherKey: CryptoKey;
let googleJwk: object;
let idToken: string;
let tokenRequest: URLSearchParams | undefined;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  googleKey = pair.privateKey;
  googleJwk = { ...(await exportJWK(pair.publicKey)), kid: 'test', alg: 'RS256', use: 'sig' };
  otherKey = (await generateKeyPair('RS256')).privateKey;
});

beforeEach(() => {
  tokenRequest = undefined;
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === 'https://oauth2.googleapis.com/token') {
      tokenRequest = init?.body as URLSearchParams;
      return Response.json({ id_token: idToken });
    }
    if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
      return Response.json({ keys: [googleJwk] });
    }
    throw new Error(`Unexpected request to ${url}`);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function signIdToken(claims: JWTPayload = {}, key = googleKey, expiresAt = '5m') {
  return new SignJWT({
    iss: 'https://accounts.google.com',
    aud: 'client-id',
    sub: 'google-user-1',
    email: 'allowed@gmail.com',
    email_verified: true,
    ...claims,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(key);
}

function cookieFrom(response: Response, name: string) {
  const header = response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${name}=`));
  return header?.split(';')[0] ?? '';
}

async function signIn(callbackState?: string) {
  const login = await app.request(`${origin}/api/auth/google/login`, {}, stagingEnv);
  const googleUrl = new URL(login.headers.get('location') ?? '');
  const state = callbackState ?? googleUrl.searchParams.get('state');
  const callback = await app.request(
    `${origin}/api/auth/google/callback?code=code&state=${state}`,
    { headers: { cookie: cookieFrom(login, '__Host-google-login') } },
    stagingEnv,
  );
  return { googleUrl, callback, session: cookieFrom(callback, '__Host-session') };
}

const listItems = (cookie: string, bindings = stagingEnv) =>
  app.request(`${origin}/api/items`, { headers: { cookie } }, bindings);

it('signs in an allowed account and opens the API', async () => {
  idToken = await signIdToken();
  const { googleUrl, callback, session } = await signIn();

  expect(googleUrl.origin).toBe('https://accounts.google.com');
  expect(googleUrl.searchParams.get('redirect_uri')).toBe(`${origin}/api/auth/google/callback`);
  expect(callback.headers.get('location')).toBe('/');

  // PKCE: the challenge sent to Google must match the verifier sent with the code.
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(tokenRequest?.get('code_verifier') ?? ''),
  );
  expect(googleUrl.searchParams.get('code_challenge')).toBe(
    base64url.encode(new Uint8Array(digest)),
  );

  const attributes = callback.headers.getSetCookie().find((cookie) => cookie.includes('session'));
  expect(attributes).toMatch(/HttpOnly/);
  expect(attributes).toMatch(/Secure/);
  expect(attributes).toMatch(/SameSite=Lax/);

  expect((await listItems(session)).status).toBe(200);
  const current = await app.request(
    `${origin}/api/auth/session`,
    { headers: { cookie: session } },
    stagingEnv,
  );
  expect(await current.json()).toEqual({ email: 'allowed@gmail.com' });
});

it('requires a session everywhere except health and sign-in', async () => {
  expect((await listItems('')).status).toBe(401);
  expect((await app.request(`${origin}/api/auth/session`, {}, stagingEnv)).status).toBe(401);
  expect((await app.request(`${origin}/api/health`, {}, stagingEnv)).status).toBe(200);
});

it.each([
  ['another account', { email: 'stranger@gmail.com' }],
  // Allowed email, but only Gmail and Workspace accounts prove who owns it today.
  ['an email Google does not vouch for', { email: 'staff@example.com' }],
])('denies %s', async (_name, claims) => {
  idToken = await signIdToken(claims);
  const { callback, session } = await signIn();
  expect(callback.headers.get('location')).toBe('/?signInError=not-allowed');
  expect(session).toBe('');
});

it('accepts an allowed Workspace account', async () => {
  idToken = await signIdToken({ email: 'staff@example.com', hd: 'example.com' });
  expect((await listItems((await signIn()).session)).status).toBe(200);
});

it.each([
  ['a token for another app', () => signIdToken({ aud: 'other-client' })],
  ['a token from another issuer', () => signIdToken({ iss: 'https://evil.example' })],
  ['an unverified email', () => signIdToken({ email_verified: false })],
  ['a token signed with another key', () => signIdToken({}, otherKey)],
  ['an expired token', () => signIdToken({}, googleKey, '-5m')],
])('rejects %s', async (_name, createToken) => {
  idToken = await createToken();
  const { callback, session } = await signIn();
  expect(callback.headers.get('location')).toBe('/?signInError=failed');
  expect(session).toBe('');
});

it('rejects a callback that this browser did not start', async () => {
  idToken = await signIdToken();
  const { callback, session } = await signIn('forged-state');
  expect(callback.headers.get('location')).toBe('/?signInError=failed');
  expect(session).toBe('');
  expect(tokenRequest).toBeUndefined();
});

it('ends access when an email leaves the list, or the session was altered or issued elsewhere', async () => {
  idToken = await signIdToken();
  const { session } = await signIn();

  expect((await listItems(session, { ...stagingEnv, ALLOWED_EMAILS: '' })).status).toBe(401);
  expect((await listItems(session, { ...stagingEnv, APP_ENV: 'production' })).status).toBe(401);
  expect((await listItems(`${session.slice(0, -4)}AAAA`)).status).toBe(401);
});

it('clears the session on sign-out', async () => {
  const response = await app.request(`${origin}/api/auth/logout`, { method: 'POST' }, stagingEnv);
  expect(response.status).toBe(303);
  expect(response.headers.get('set-cookie')).toMatch(/^__Host-session=;.*Max-Age=0/);
});
```

## Things to know

- **Local development and tests** use the local configuration, which skips Google and signs in as `dev@example.com`. Try the real flow on Staging.
- **Only Gmail and Google Workspace accounts work.** A Google account registered with another email address is denied even when that address is on the list, because [Google does not vouch for its current owner](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
- **`ALLOWED_EMAILS` holds about 200 emails**, because a Worker secret is limited to [5 KB](https://developers.cloudflare.com/workers/platform/limits/#environment-variables). For more people, keep the list in a D1 table and change `isAllowed` to query it.
- **Removing an email from `ALLOWED_EMAILS`** ends that person's access as soon as the change is deployed. Changing `SESSION_SECRET` signs everyone out. Signing out clears the cookie in that browser only, so a stolen cookie stays valid until it expires after 8 hours.
- **`pnpm test` and `pnpm dev` warn about missing secrets** because the local configuration declares them too. The local identity does not use them, so you can ignore the warning.
- **To record who changed what**, log each write with its author, for example `console.log({ event: 'item_created', id: item.id, by: c.get('userEmail') })`. Emails are personal data, so limit who can read the logs.
- **The page itself stays public.** Only `/api/*` requires a session, so never put private data in the client bundle.
- **To store a user in D1**, key it by Google's `sub`, not by email: an email can change or move to another person.
- **More providers**, such as Microsoft or GitHub, each need their own verification code. If you need several, use Cloudflare Access instead.
