import { postWithAppwriteJwt } from '@/lib/api/jwt-fetch';
import type { VerifiedResidentUser } from '@/lib/resident-user-validation';

export async function verifyResidentAuthUser(query: string): Promise<VerifiedResidentUser> {
  const { user } = await postWithAppwriteJwt<{ user: VerifiedResidentUser }>(
    '/api/admin/resident-users/verify',
    { query }
  );
  return user;
}

export async function createResidentAuthUser(input: {
  name: string;
  email: string;
  password: string;
  loginId?: string;
}): Promise<VerifiedResidentUser> {
  const { user } = await postWithAppwriteJwt<{ user: VerifiedResidentUser }>(
    '/api/admin/resident-users',
    input
  );
  return user;
}
