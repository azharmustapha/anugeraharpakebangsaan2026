import { requireAdmin } from '@/lib/auth/admin';
import HallPlanAdminPage from './page-client';

export default async function Page() {
  await requireAdmin();
  return <HallPlanAdminPage />;
}
