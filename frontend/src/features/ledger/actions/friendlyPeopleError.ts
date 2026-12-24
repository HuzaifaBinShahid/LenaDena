import { peopleErrorMessage } from "@/features/people/people";
import { ApiError } from "@/lib/api";

/** Swaps a People error code for friendly copy (naming the person on a duplicate); other errors pass through. */
export function friendlyPeopleError(error: unknown, options: { name?: string | undefined; peopleRoute?: boolean }) {
  if (!(error instanceof ApiError)) return error;
  const message = peopleErrorMessage(error, options);
  return message ? new ApiError(message, error.status, error.code, error.details) : error;
}
