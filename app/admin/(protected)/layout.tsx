import { requireAdmin } from '@/lib/auth/admin';
import { ConcertRibbon } from '@/components/concert-artwork';
import { AdminIdentityProvider } from '@/components/admin-identity';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { displayName } = await requireAdmin();
  return <AdminIdentityProvider displayName={displayName}><div className="admin-theme-strip mx-auto max-w-7xl px-4 pt-6 sm:px-6"><ConcertRibbon /></div>{children}</AdminIdentityProvider>;
}
