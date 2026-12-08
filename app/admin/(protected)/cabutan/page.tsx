import SimpleDrawScreen from '@/components/simple-draw-screen';
import { requireAdmin } from '@/lib/auth/admin';
export default async function CabutanBertuahPage() {
  await requireAdmin();
  return <SimpleDrawScreen />;
}
