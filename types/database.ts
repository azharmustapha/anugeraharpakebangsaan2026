export interface Perhimpunan {
    /** Legacy random-seating settings; kept for history, no longer used. */
    jumlah_meja?: number | null;
    peserta_semeja?: number | null;
    jumlah_cabutan?: number | null;
    id: string;
    tajuk: string;
    tema?: string | null;
    tarikh: string;
    masa_mula: string;
    lokasi: string;
    kod_sesi: string;
    status_aktif: boolean;
    penganjur?: string;
    dicipta_pada?: string;
}

export interface AuditEntry {
    id: string;
    occurred_at: string;
    actor_id: string | null;
    actor_email: string | null;
    actor_role: string;
    table_name: string;
    operation: 'INSERT' | 'UPDATE' | 'DELETE';
    record_id: string;
    record_label: string | null;
    event_id: string | null;
    before_data: Record<string, unknown> | null;
    after_data: Record<string, unknown> | null;
}

export interface DrawExclusions {
    kecuali_cabutan_slot?: boolean;
    kecuali_cabutan_utama?: boolean;
}

export interface PendaftaranPeserta extends DrawExclusions {
    id: string;
    perhimpunan_id: string;
    nama_pegawai: string;
    no_kp: string;
    /** Shown to users as "Kementerian/Agensi". */
    bahagian_unit: string | null;
    emel: string | null;
    jawatan?: string | null;
    no_telefon_bimbit?: string | null;
    /** Secretariat-assigned table label from the Excel upload, e.g. '12' or 'VIP 1'. */
    no_meja?: string | null;
    didaftar_oleh?: string | null;
    menggantikan_nama?: string | null;
    dicipta_pada: string;
}

export interface KehadiranPeserta extends DrawExclusions {
    id: string;
    perhimpunan_id: string;
    pendaftaran_id?: string | null;
    kaedah_pengesahan?: 'kendiri' | 'admin' | 'legasi';
    disahkan_oleh?: string | null;
    nama_pegawai: string;
    bahagian_unit: string;
    emel?: string | null;
    akur_janji_pada?: string | null;
    waktu_hadir: string;
    token_pasport: string;
    no_pasport?: number;
    /** Copied from the preregistration at check-in and kept in sync by admin edits. */
    no_meja?: string | null;
    dicipta_pada?: string;
}

export interface AturCara {
    id: string;
    perhimpunan_id: string;
    masa_mula: string | null;
    masa_tamat?: string | null;
    tajuk_agenda: string;
    keterangan?: string | null;
    turutan: number;
    status_selesai: boolean;
    dicipta_pada?: string;
}

export interface DaftarKehadiranPayload {
    kod_sesi: string;
    nama_pegawai: string;
    bahagian_unit: string;
    emel: string;
    akur_janji: boolean;
}

export interface CabutanPemenang {
    id: string;
    perhimpunan_id: string;
    peserta_id: string;
    nama_pegawai: string;
    bahagian_unit: string;
    no_pasport: number;
    dicipta_pada: string;
    nombor_hadiah?: number | null;
    status_pemenang?: 'menunggu' | 'disahkan' | 'tidak_hadir';
}

export interface PassportData {
    nama_pegawai: string;
    bahagian_unit: string;
    waktu_hadir: string;
    token_pasport: string;
    no_pasport?: number;
    no_meja?: string | null;
    perhimpunan: Pick<Perhimpunan, 'tajuk' | 'tema' | 'tarikh' | 'lokasi' | 'kod_sesi'>;
}
