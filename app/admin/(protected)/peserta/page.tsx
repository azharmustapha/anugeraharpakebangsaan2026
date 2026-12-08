import { requireAdmin } from '@/lib/auth/admin';
import AdminPage from './page-client';

export default async function Page() {
  await requireAdmin();
  return <AdminPage />;
}
