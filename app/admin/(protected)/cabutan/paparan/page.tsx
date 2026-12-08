import CabutanProjector from '@/components/cabutan-projector';
import { requireAdmin } from '@/lib/auth/admin';

export default async function CabutanPaparanPage() {
  await requireAdmin();
  return <CabutanProjector />;
}
