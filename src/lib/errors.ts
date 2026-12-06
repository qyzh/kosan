import { AppwriteException } from 'appwrite';

const AUTH_401_TYPE_MESSAGES: Record<string, string> = {
  user_invalid_credentials: 'Invalid email/User ID or password. Please check your credentials.',
  user_blocked: 'This account is disabled. Please contact the kosan admin.',
  user_invalid_token: 'Login token is invalid or expired. Please try signing in again.',
  user_session_already_exists: 'Another session is already active. Please try signing in again.',
};

export type AppErrorKind =
  | 'SESSION_EXPIRED'
  | 'NO_ACCESS'
  | 'ACCOUNT_DISABLED'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'DELETE_RESTRICTED'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'NETWORK'
  | 'UNKNOWN';

export type AppErrorContext =
  | 'room'
  | 'room-delete'
  | 'room-addon'
  | 'tenant'
  | 'tenant-delete'
  | 'addon'
  | 'addon-delete'
  | 'payment'
  | 'payment-delete'
  | 'ticket'
  | 'announcement'
  | 'storage'
  | 'handle'
  | 'auth';

export interface AppErrorInfo {
  kind: AppErrorKind;
  title: string;
  message: string;
  actionHint?: string;
  field?: string;
  isNoAccess: boolean;
}

export interface ParseAppErrorOptions {
  context?: AppErrorContext;
  fallback?: string;
}

const CONFLICT_DEFINITIONS: Partial<
  Record<AppErrorContext, { message: string; actionHint?: string; field?: string }>
> = {
  room: {
    field: 'number',
    message: 'This room number already exists.',
    actionHint: 'Enter a unique room number before saving.',
  },
  addon: {
    field: 'name',
    message: 'An add-on with this name already exists.',
    actionHint: 'Use a unique catalog add-on name.',
  },
  tenant: {
    message: 'A tenant with this unique NIK, phone number, or User ID already exists.',
    actionHint: 'Check existing tenant records or update the current resident instead.',
  },
  payment: {
    message: 'A bill for this tenant and billing period already exists.',
    actionHint: 'Update the existing bill in Payments instead of creating a duplicate.',
  },
  handle: {
    field: 'loginId',
    message: 'This User ID handle is already taken.',
    actionHint: 'Choose a different handle or pick a new 3-digit tag.',
  },
  'room-addon': {
    message: 'This add-on is already assigned to the room.',
  },
};

const DELETE_RESTRICTED_DEFINITIONS: Partial<
  Record<AppErrorContext, { message: string; actionHint: string }>
> = {
  'room-delete': {
    message: 'This room cannot be deleted because a tenant is still assigned to it.',
    actionHint: 'Reassign or detach the tenant from this room first.',
  },
  'tenant-delete': {
    message: 'This tenant cannot be deleted because they have existing payment records.',
    actionHint: 'Edit their status to Moved Out instead to preserve billing history.',
  },
  'addon-delete': {
    message: 'This add-on cannot be deleted while it is assigned to one or more rooms.',
    actionHint: 'Unassign it from all rooms first, or mark it inactive.',
  },
};

function isNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('fetch failed') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed')
  );
}

function isDeleteRestrictedError(error: AppwriteException, context?: AppErrorContext): boolean {
  const type = (error.type ?? '').toLowerCase();
  const msg = error.message.toLowerCase();
  if (
    type === 'row_delete_restricted' ||
    msg.includes('restrict') ||
    msg.includes('cannot be deleted') ||
    msg.includes('referenced')
  ) {
    return true;
  }
  return (
    (context === 'room-delete' || context === 'tenant-delete' || context === 'addon-delete') &&
    (error.code === 400 || error.code === 409)
  );
}

/**
 * Chat is optional and provisioned by `npm run setup`. A missing table/column
 * or a role that cannot read ticket_messages rows means "no chat yet", not a
 * dashboard-wide failure. Session failures (other 401s) are deliberately not
 * swallowed here so they still surface to the user.
 */
export function isTicketChatUnavailableError(error: unknown): boolean {
  if (!(error instanceof AppwriteException)) return false;
  const type = (error.type ?? '').toLowerCase();
  return (
    error.code === 404 ||
    error.code === 403 ||
    (error.code === 400 && (type.includes('attribute') || type.includes('column'))) ||
    type === 'table_not_found' ||
    type === 'collection_not_found' ||
    (error.code === 401 && type === 'user_unauthorized')
  );
}

/**
 * Normalizes Appwrite and client errors into structured, actionable definitions
 * focused on dashboard input errors and no-access / session failures.
 */
export function parseAppError(
  error: unknown,
  options: ParseAppErrorOptions = {}
): AppErrorInfo {
  const { context, fallback = 'An unexpected error occurred. Please try again.' } = options;

  if (isNetworkError(error)) {
    return {
      kind: 'NETWORK',
      title: 'Connection error',
      message: 'Could not reach Appwrite.',
      actionHint: 'Check your internet connection and try again.',
      isNoAccess: false,
    };
  }

  if (error instanceof AppwriteException) {
    if (error.code === 401) {
      if (error.type === 'user_blocked') {
        return {
          kind: 'ACCOUNT_DISABLED',
          title: 'Account disabled',
          message: AUTH_401_TYPE_MESSAGES.user_blocked,
          actionHint: 'Contact your kosan admin to re-enable your account.',
          isNoAccess: true,
        };
      }

      if (
        error.type === 'user_invalid_credentials' ||
        error.type === 'user_invalid_token' ||
        error.type === 'user_session_already_exists'
      ) {
        return {
          kind: 'NO_ACCESS',
          title: 'Sign-in rejected',
          message: AUTH_401_TYPE_MESSAGES[error.type],
          isNoAccess: true,
        };
      }

      if (context === 'storage') {
        return {
          kind: 'NO_ACCESS',
          title: 'No file access',
          message: 'You do not have permission to access private storage (kos-files).',
          actionHint: 'Sign in again or confirm your kos-admin or kos-staff team membership.',
          isNoAccess: true,
        };
      }

      if (error.type === 'user_unauthorized') {
        return {
          kind: 'NO_ACCESS',
          title: 'Permission denied',
          message:
            error.message ||
            'Your account does not have permission for this dashboard action.',
          actionHint: 'Ensure your account belongs to the required kos-admin or kos-staff team.',
          isNoAccess: true,
        };
      }

      if (
        error.type === 'general_unauthorized_scope' &&
        !error.message.toLowerCase().includes('role: guests')
      ) {
        return {
          kind: 'NO_ACCESS',
          title: 'Permission denied',
          message:
            error.message ||
            'Missing required Appwrite scopes or permissions for this action.',
          actionHint: 'Confirm your team membership and Appwrite API key scopes.',
          isNoAccess: true,
        };
      }

      return {
        kind: 'SESSION_EXPIRED',
        title: 'Session expired',
        message: 'Your session has expired or you no longer have access.',
        actionHint: 'Sign in again to continue.',
        isNoAccess: true,
      };
    }

    if (isDeleteRestrictedError(error, context)) {
      const def = context ? DELETE_RESTRICTED_DEFINITIONS[context] : undefined;
      return {
        kind: 'DELETE_RESTRICTED',
        title: 'Cannot delete record',
        message: def?.message ?? (error.message || 'This record is still linked to other data.'),
        actionHint: def?.actionHint ?? 'Remove linked references before deleting.',
        isNoAccess: false,
      };
    }

    if (error.code === 403) {
      return {
        kind: 'NO_ACCESS',
        title: context === 'storage' ? 'No file access' : 'No access',
        message:
          context === 'storage'
            ? 'Access denied to private storage bucket (kos-files).'
            : 'Your account does not have permission for this dashboard action.',
        actionHint: 'Ensure your account belongs to the required kos-admin or kos-staff team.',
        isNoAccess: true,
      };
    }

    if (error.code === 409) {
      const def = context ? CONFLICT_DEFINITIONS[context] : undefined;
      return {
        kind: 'CONFLICT',
        title: 'Duplicate record',
        message: def?.message ?? 'A record with the same unique value already exists.',
        actionHint: def?.actionHint,
        field: def?.field,
        isNoAccess: false,
      };
    }

    if (error.code === 400) {
      return {
        kind: 'VALIDATION',
        title: 'Invalid input',
        message: error.message || 'Some input values were rejected by Appwrite.',
        actionHint: 'Check required fields, numbers, and date formats, then try again.',
        isNoAccess: false,
      };
    }

    if (error.code === 404) {
      const type = (error.type ?? '').toLowerCase();
      const msg = error.message.toLowerCase();
      const isMissingTable =
        type === 'table_not_found' ||
        type === 'collection_not_found' ||
        type === 'database_not_found' ||
        msg.includes('table') ||
        msg.includes('collection') ||
        msg.includes('database');

      if (isMissingTable) {
        return {
          kind: 'NOT_FOUND',
          title: context === 'handle' ? 'User ID table not ready' : 'Table not provisioned',
          message:
            context === 'handle'
              ? 'The user_handles table has not been created in Appwrite yet.'
              : 'A required Appwrite table or database could not be found.',
          actionHint: 'Run npm run setup on the server to provision missing Appwrite tables.',
          isNoAccess: false,
        };
      }

      return {
        kind: 'NOT_FOUND',
        title: context === 'storage' ? 'File not found' : 'Record not found',
        message:
          context === 'storage'
            ? 'The file could not be found in private storage (kos-files).'
            : 'The requested record could not be found (it may have been deleted).',
        isNoAccess: false,
      };
    }

    if (error.code === 429) {
      return {
        kind: 'RATE_LIMITED',
        title: 'Too many requests',
        message: 'Too many requests were sent in a short period.',
        actionHint: 'Wait a few seconds and try again.',
        isNoAccess: false,
      };
    }
  }

  const message =
    (error instanceof AppwriteException || error instanceof Error) && error.message
      ? error.message
      : fallback;

  return {
    kind: 'UNKNOWN',
    title: 'Request failed',
    message,
    isNoAccess: false,
  };
}
