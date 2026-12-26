# Recipes

Optional how-tos for a `Connected Project`. Nothing here is part of the `Base Template`: follow a recipe only when a project needs it, so the template itself stays lean.

| Recipe                                                   | Use it when                                                |
| -------------------------------------------------------- | ---------------------------------------------------------- |
| [Sign-in with Cloudflare Access](./cloudflare-access.md) | Only named people may use the app                          |
| [Sign-in with Google in the app](./google-sign-in.md)    | The app needs its own sign-in screen                       |
| [Scheduled jobs](./scheduled-jobs.md)                    | Work must run on a schedule                                |
| [D1 backup and restore](./d1-backup.md)                  | You need to undo a bad change or keep a copy outside of D1 |

After following a recipe, run `pnpm verify`.

## Choose a sign-in option

Use one of the two, not both. Both give routes the signed-in user as `c.get('userEmail')`, so you can switch later without changing them.

|                  | Cloudflare Access                                                          | Google in the app                            |
| ---------------- | -------------------------------------------------------------------------- | -------------------------------------------- |
| Ways to sign in  | Google (including Gmail), Cloudflare account, email PIN, passkey, and more | Gmail and Google Workspace accounts          |
| What it protects | The whole site, before the Worker runs                                     | `/api/*` only; the page itself stays public  |
| Sign-in screen   | Cloudflare's                                                               | Yours                                        |
| Who may sign in  | A policy in the Cloudflare dashboard                                       | The `ALLOWED_EMAILS` secret                  |
| How many people  | 50 on the Zero Trust Free plan, counted across every app in the account    | About 200: the email list must fit in 5 KB   |
| Code to maintain | One middleware                                                             | Sign-in routes, sessions, and client screens |

Start with **Cloudflare Access** for a team of up to 50 people. Choose **Google in the app** when more people need access and you do not want to pay per person, or when visitors must see your own sign-in screen or a public page first.
