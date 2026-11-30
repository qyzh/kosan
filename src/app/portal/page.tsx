import { PortalGuard } from '@/components/auth/portal-guard';
import { TenantPortalView } from '@/components/portal/tenant-portal-view';

export default function PortalPage() {
  return (
    <PortalGuard>
      <TenantPortalView />
    </PortalGuard>
  );
}
