// @ts-nocheck
import { toast } from "sonner";

type AnyErr = { message?: string; code?: string } | Error | null | undefined;

const CODE_MAP: Record<string, string> = {
  "23505": "A record with that value already exists.",
  "23503": "Related record is missing or in use.",
  "23502": "A required field is missing.",
  "23514": "Value does not meet the required rules.",
  "42501": "You don't have permission to perform this action.",
  PGRST301: "You don't have permission to perform this action.",
  PGRST116: "Record not found.",
};

export function friendlyDbError(err: AnyErr): string {
  if (!err) return "An unexpected error occurred.";
  const code = (err as { code?: string }).code;
  if (code && CODE_MAP[code]) return CODE_MAP[code];
  const msg = (err as { message?: string }).message ?? "";
  if (/row-level security/i.test(msg)) return "You don't have permission to perform this action.";
  if (/duplicate key/i.test(msg)) return "A record with that value already exists.";
  if (/violates foreign key/i.test(msg)) return "Related record is missing or in use.";
  if (/violates not-null/i.test(msg)) return "A required field is missing.";
  if (/invalid login credentials/i.test(msg)) return "Invalid email or password.";
  if (/email not confirmed/i.test(msg)) return "Please confirm your email before signing in.";
  if (/user already registered/i.test(msg)) return "An account with that email already exists.";
  return "An unexpected error occurred. Please try again.";
}

export function toastDbError(err: AnyErr, context?: string): void {
  if (typeof console !== "undefined") console.error(context ?? "[db-error]", err);
  toast.error(friendlyDbError(err));
}
