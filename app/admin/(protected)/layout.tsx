import { requireAdmin } from '@/lib/auth/admin';
import { ConcertRibbon } from '@/components/concert-artwork';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <><div className="admin-theme-strip mx-auto max-w-7xl px-4 pt-6 sm:px-6"><ConcertRibbon /></div>{children}</>;
}
