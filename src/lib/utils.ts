import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { AppwriteException } from 'appwrite';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getAppwriteErrorMessage(
  error: unknown,
  fallback = 'An unexpected error occurred. Please try again.'
): string {
  if (error instanceof AppwriteException) {
    if (error.code === 409) {
      return 'A record with the same unique value already exists.';
    }
    if (error.code === 401) {
      return 'Your session has expired or you do not have permission for this action.';
    }
    if (error.code === 403) {
      return 'Access denied. Ensure your account belongs to the kos-admin team.';
    }
    if (error.code === 404) {
      return 'The requested record could not be found.';
    }
    if (error.message) {
      return error.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
