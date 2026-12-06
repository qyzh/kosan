import { NextResponse } from 'next/server';
import { AppwriteException } from 'node-appwrite';

/**
 * Maps an Appwrite error thrown by an API-key powered operator route to a JSON
 * response, keeping scope problems distinguishable from missing rows.
 */
export function operatorRouteErrorResponse(
  error: unknown,
  notFoundMessage: string,
  fallbackMessage: string
): NextResponse {
  if (error instanceof AppwriteException) {
    if (error.code === 404) {
      return NextResponse.json({ error: notFoundMessage }, { status: 404 });
    }
    if (error.code === 401 || error.code === 403 || error.type === 'general_unauthorized_scope') {
      return NextResponse.json(
        { error: 'Server API key is missing required scope (rows.read, rows.write).' },
        { status: 503 }
      );
    }
    if (error.code === 400) {
      return NextResponse.json({ error: error.message || fallbackMessage }, { status: 400 });
    }
  }
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
