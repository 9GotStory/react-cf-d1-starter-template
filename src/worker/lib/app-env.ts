// Shared by every Hono instance. Add request-scoped `Variables` here.
export interface AppEnv {
  Bindings: Cloudflare.Env;
}
