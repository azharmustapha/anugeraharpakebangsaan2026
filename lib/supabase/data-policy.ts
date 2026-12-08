const privateTables = new Set(['admin_users', 'kehadiran_peserta', 'pendaftaran_peserta', 'cabutan_pemenang', 'audit_trail']);
const privateFunctions = new Set([
  'admin_check_in_participant', 'create_event', 'create_event_with_seating', 'draw_cabutan_winner',
  'draw_main_prize', 'draw_simple_winner', 'preregister_participants', 'resolve_main_prize',
  'set_active_event', 'set_draw_total', 'set_event_seating', 'set_lucky_draw_exclusion',
  'set_participant_draw_exclusion', 'update_event_details', 'update_event_with_seating',
  'update_preregistered_participant', 'is_admin',
]);

export function dataAccess(path: string[], method: string): 'public' | 'admin' | null {
  const read = method === 'GET' || method === 'HEAD';
  if (path.length === 1) {
    if (read && ['perhimpunan', 'atur_cara'].includes(path[0])) return 'public';
    if (read && privateTables.has(path[0])) return 'admin';
    if (path[0] === 'atur_cara' && ['POST', 'PATCH', 'DELETE'].includes(method)) return 'admin';
  }
  if (path.length === 2 && path[0] === 'rpc') {
    if (['get_passport', 'get_attendance_count'].includes(path[1]) && (read || method === 'POST')) return 'public';
    if (path[1] === 'check_in_participant' && method === 'POST') return 'public';
    if (privateFunctions.has(path[1]) && method === 'POST') return 'admin';
  }
  return null;
}
