import { NextResponse } from 'next/server';
import { isValidBillId } from '@/lib/bills';
import { createServerAdminClients, requireResidentRequest } from '@/lib/server/appwrite-admin';
import { getResidentBill, residentBillErrorResponse } from '@/lib/server/resident-bills';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireResidentRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { config, tenant } = auth;
  const { id } = await context.params;
  if (!isValidBillId(id)) {
    return NextResponse.json({ error: 'Bill not found.' }, { status: 404 });
  }

  const { tablesDB } = createServerAdminClients(config);
  try {
    const bill = await getResidentBill(tablesDB, config, tenant.$id, id);
    if (!bill) {
      return NextResponse.json({ error: 'Bill not found.' }, { status: 404 });
    }
    return NextResponse.json({ bill });
  } catch (error) {
    return residentBillErrorResponse(error, 'Failed to load the bill.');
  }
}
