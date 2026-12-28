import type { Context } from 'hono';
import type { z } from 'zod';

type ValidationResult = { success: true } | { success: false; error: z.core.$ZodError };

/** Pass as the third argument of `zValidator` to answer invalid input with the standard error envelope. */
export function rejectInvalid(result: ValidationResult, c: Context) {
  if (result.success) {
    return undefined;
  }

  return c.json(
    {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    },
    400,
  );
}
