# Sign-in with Cloudflare Access

Restrict a deployed app to named people without building a login system. [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/) handles sign-in in front of the Worker, and the Worker verifies the token that Access attaches to every request.

## 1. Turn on Access for each deployed Worker

In the Cloudflare dashboard, open **Workers & Pages** > your Worker > **Access** > **Protect this Worker behind Access**. Choose **All traffic**, choose who can sign in, and select **Apply Access**. Do this for both the Staging and the Production Worker.

Access then covers every address of that Worker: its `workers.dev` hostname, custom domains, and previews.

## Sign in with Google

New Zero Trust organizations let people sign in with a Cloudflare account. To let them use Gmail or any other Google account:

1. In the [Google Cloud console](https://console.cloud.google.com/), create an OAuth client of type **Web application**, following [Cloudflare's Google guide](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/google/) for the origin and redirect URI.
2. In the Cloudflare dashboard, open **Zero Trust** > **Integrations** > **Identity providers** > **Add new identity provider** > **Google**, enter the client ID and client secret, turn on **Proof Key for Code Exchange (PKCE)**, and save.
3. Select **Test** next to Google, then allow Google as a login method in the Access application of each Worker.
4. In the application's Access policy, allow specific email addresses. Allowing everyone would admit any Google account.

Other [identity providers](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/) are set up the same way, including Google Workspace (which adds groups), Microsoft Entra ID, a one-time PIN by email, and passkeys. You can offer several at once, and none of them changes the code below.

## 2. Collect two values

- **Team domain**: `https://<your-team-name>.cloudflareaccess.com`.
- **AUD tag** of each Worker's Access application: **Zero Trust** > **Access controls** > **Applications** > **Edit** > **Additional settings** > **Application Audience (AUD) Tag**. Staging and Production have different tags.

## 3. Add them to `cloudflare.config.ts`

```ts
function worker(
  name: string,
  appEnv: string,
  database: { name: string; id: string },
  accessAud = '',
) {
  return {
    worker: {
      // ...existing settings
      env: {
        APP_ENV: bindings.text(appEnv),
        DB: bindings.d1(database),
        ACCESS_TEAM_DOMAIN: bindings.text('https://<your-team-name>.cloudflareaccess.com'),
        ACCESS_AUD: bindings.text(accessAud),
      },
    },
  };
}
```

Pass each environment's AUD tag as the fourth argument in the `staging` and `prod` cases. The local case needs none.

## 4. Verify the token in the Worker

Workers that serve static assets, as this template does, do not receive `ctx.access`. Verify the `Cf-Access-Jwt-Assertion` header instead ([Validate JWTs](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)).

```bash
pnpm add jose
```

Create `src/worker/middleware/require-access.ts`:

```ts
import { createMiddleware } from 'hono/factory';
import { createRemoteJWKSet, jwtVerify } from 'jose';

interface AccessEnv {
  Bindings: Cloudflare.Env;
  Variables: { userEmail: string };
}

let keys: ReturnType<typeof createRemoteJWKSet> | undefined;

export const requireAccess = createMiddleware<AccessEnv>(async (c, next) => {
  // Access does not run in local development, so use a fixed identity there.
  if (c.env.APP_ENV === 'local') {
    c.set('userEmail', 'dev@example.com');
    return next();
  }

  const unauthenticated = () =>
    c.json({ error: { code: 'UNAUTHENTICATED', message: 'Sign-in required' } }, 401);

  const token = c.req.header('Cf-Access-Jwt-Assertion');
  if (!token) {
    return unauthenticated();
  }

  try {
    keys ??= createRemoteJWKSet(new URL(`${c.env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`));
    const { payload } = await jwtVerify(token, keys, {
      issuer: c.env.ACCESS_TEAM_DOMAIN,
      audience: c.env.ACCESS_AUD,
    });
    // Service tokens carry no email, so they cannot act as a user.
    if (typeof payload.email !== 'string' || payload.email === '') {
      return unauthenticated();
    }
    c.set('userEmail', payload.email);
  } catch (error) {
    console.error('Access token rejected', error);
    return unauthenticated();
  }

  return next();
});
```

Apply it in `src/worker/app.ts`, and add `Variables` to both `Hono` type parameters so routes can read the signed-in user with `c.get('userEmail')`:

```ts
import { except } from 'hono/combine';
import { requireAccess } from './middleware/require-access';

type WorkerVariables = { userEmail: string };

const baseApp = new Hono<{ Bindings: WorkerBindings; Variables: WorkerVariables }>();

baseApp.use('/api/*', secureHeaders());
baseApp.use('/api/*', except('/api/health', requireAccess));
```

## Things to know

- **Local development and tests** use the local configuration, so they need no token and the existing Worker tests keep passing. `Deployment Preflight` refuses to deploy the local configuration.
- **The deploy smoke check** calls `/api/health` without signing in, so Access blocks it once it covers the Worker. Either give the workflow an Access service token and send its `CF-Access-Client-Id` and `CF-Access-Client-Secret` headers from the smoke check step, or remove the `APP_URL` variable to skip the check.
- **To record who changed what**, log each write with its author, for example `console.log({ event: 'item_created', id: item.id, by: c.get('userEmail') })`. Emails are personal data, so limit who can read the logs.
- **Each person who signs in takes a seat**, and the Zero Trust Free plan has 50. One person takes one seat however many apps they use, but keeps it until you remove them. When no seat is left, new people are blocked. To free seats automatically, open **Zero Trust** > **Settings** > **Admin controls** > **Remove inactive users from seats** ([seat management](https://developers.cloudflare.com/cloudflare-one/team-and-resources/users/seat-management/)).
- **Who may sign in** is an [Access policy](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/), managed in the dashboard. This code only proves that a request passed that policy.
