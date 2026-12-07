import { NextResponse } from 'next/server';
import { createServerAdminClients, requireResidentRequest } from '@/lib/server/appwrite-admin';
import { listResidentBills, residentBillErrorResponse } from '@/lib/server/resident-bills';

/**
 * The signed-in resident's own bills, newest first, for the "Related bill"
 * picker on the portal ticket form. Residents have no read access to
 * `payments`; this route resolves the tenant from the JWT and returns only
 * summaries (no proof file IDs or notes).
 */
export async function GET(request: Request) {
  const auth = await requireResidentRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config, tenant } = auth;
  const { tablesDB } = createServerAdminClients(config);

  try {
    const bills = await listResidentBills(tablesDB, config, tenant.$id);
    return NextResponse.json({ bills });
  } catch (error) {
    return residentBillErrorResponse(error, 'Failed to load your bills.');
  }
}
