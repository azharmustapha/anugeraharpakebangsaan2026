'use client';

import { createContext, useContext } from 'react';

const AdminIdentityContext = createContext<{ displayName: string } | null>(null);

export function AdminIdentityProvider({ displayName, children }: { displayName: string; children: React.ReactNode }) {
  return <AdminIdentityContext.Provider value={{ displayName }}>{children}</AdminIdentityContext.Provider>;
}

export function useAdminIdentity() {
  return useContext(AdminIdentityContext) ?? { displayName: 'Admin' };
}
