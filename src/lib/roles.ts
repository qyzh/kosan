export type AppRole = 'admin' | 'staff' | 'tenant';

export interface RoleCapabilities {
  role: AppRole | null;
  isAdmin: boolean;
  isStaff: boolean;
  canAccessDashboard: boolean;
  canManageRooms: boolean;
  canUpdateRoomStatus: boolean;
  canManageAddons: boolean;
  canViewTenants: boolean;
  canManageTenants: boolean;
  canMarkPaymentsPaid: boolean;
  canCreateOrDeletePayments: boolean;
  canRemoveStoredFiles: boolean;
  canCreateOrUpdateTickets: boolean;
  canDeleteTickets: boolean;
  canPostAnnouncements: boolean;
  canManageAllAnnouncements: boolean;
}

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Admin',
  staff: 'Penjaga Kos',
  tenant: 'Penghuni',
};

export function getRoleCapabilities(role: AppRole | null): RoleCapabilities {
  const isAdmin = role === 'admin';
  const isStaff = role === 'staff';
  const isDashboardOperator = isAdmin || isStaff;

  return {
    role,
    isAdmin,
    isStaff,
    canAccessDashboard: isDashboardOperator,
    canManageRooms: isAdmin,
    canUpdateRoomStatus: isDashboardOperator,
    canManageAddons: isAdmin,
    canViewTenants: isDashboardOperator,
    canManageTenants: isAdmin,
    canMarkPaymentsPaid: isDashboardOperator,
    canCreateOrDeletePayments: isAdmin,
    canRemoveStoredFiles: isAdmin,
    canCreateOrUpdateTickets: isDashboardOperator || role === 'tenant',
    canDeleteTickets: isAdmin,
    canPostAnnouncements: isDashboardOperator,
    canManageAllAnnouncements: isAdmin,
  };
}
