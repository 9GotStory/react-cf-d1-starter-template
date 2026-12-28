import { env } from 'cloudflare:workers';

export function envWithFailingDatabase(error: Error): Cloudflare.Env {
  const DB = {
    prepare: () => {
      throw error;
    },
  } as unknown as D1Database;

  return { ...env, DB };
}
