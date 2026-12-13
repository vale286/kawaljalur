'use client';

import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { INCIDENT_RADIUS_KM, INCIDENT_WINDOW_DAYS } from '@/lib/rules';
import { ModalPortal } from './ModalPortal';

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function RulesModal({ open, onClose }: RulesModalProps) {
  if (!open) return null;

  return (
    <ModalPortal open={open} onClose={onClose}>
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between bg-gradient-to-r from-[#0B3C8C] via-[#1E88E5] to-[#38BDF8] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5" />
            <div>
              <h2 className="text-sm font-extrabold">Aturan Label Internal dan Asumsi</h2>
              <p className="text-[11px] text-sky-100">
                Klasifikasi internal aplikasi KawalJalur: bukan status peringatan resmi PVMBG
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-3 text-xs text-slate-700 kj-scrollbar">
          <div className="rounded-xl border border-red-200 bg-red-50 p-3">
            <div className="font-extrabold text-red-800">1. Prioritas Eskalasi (Merah)</div>
            <p className="mt-1">
              Segmen berada di dalam zona <code>volcano</code> (Kawasan Rawan Bencana / KRB gunung
              api) dan gunung api tersebut berstatus <strong>Level III (Siaga)</strong> atau{' '}
              <strong>Level IV (Awas)</strong> pada data MAGMA.
            </p>
          </div>

          <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
            <div className="font-extrabold text-orange-800">2. Perlu Ditinjau (Oranye)</div>
            <ul className="mt-1 list-disc pl-4 space-y-1">
              <li>
                Segmen berada di zona <code>volcano</code> (KRB) saat gunung berstatus{' '}
                <strong>Level I (Normal)</strong> atau <strong>Level II (Waspada)</strong>.
              </li>
              <li>
                Atau zona <code>ground_movement.unsur</code> bernilai <strong>Tinggi</strong>.
              </li>
              <li>
                Atau terdapat laporan kejadian gempa bumi atau gerakan tanah dalam{' '}
                <strong>{INCIDENT_WINDOW_DAYS} hari terakhir</strong> dalam radius{' '}
                <strong>{INCIDENT_RADIUS_KM} km</strong> dari titik sampel segmen.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-slate-300 bg-slate-100 p-3">
            <div className="font-extrabold text-slate-800">3. Data Belum Lengkap (Abu-abu)</div>
            <p className="mt-1">
              Cek zona gagal, nama gunung pada poligon KRB tidak dapat dicocokkan ke daftar gunung
              aktif MAGMA, atau cache data MAGMA kedaluwarsa/gagal diperbarui, dan tidak ada pemicu
              di atas.
            </p>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
            <div className="font-extrabold text-sky-800">4. Tidak Terpapar (Biru)</div>
            <p className="mt-1">
              Seluruh data lengkap dan tidak ada satu pun pemicu di atas.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5">
            <div className="font-extrabold text-slate-900">Catatan Penting dan Asumsi</div>
            <ul className="list-disc pl-4 space-y-1">
              <li>
                <strong>Label rute</strong> mengikuti segmen dengan tingkat label tertinggi.
              </li>
              <li>
                <strong>Asumsi awal</strong>: jendela waktu kejadian adalah{' '}
                <strong>{INCIDENT_WINDOW_DAYS} hari</strong> dan radius pencarian adalah{' '}
                <strong>{INCIDENT_RADIUS_KM} km</strong>, dihitung dari titik sampel tiap ±2 km.
              </li>
              <li>
                <strong>Informasi tambahan (tidak menaikkan label)</strong>: kerentanan gerakan tanah{' '}
                <em>Menengah</em>, zona gempa, zona tsunami, dan <code>volcano_advisory</code>{' '}
                (pemodelan, bukan zona KRB).
              </li>
              <li>
                <strong>Nilai null</strong> dari API zona ditulis apa adanya sebagai{' '}
                <em>&ldquo;tidak ada zona terdata di titik sampel&rdquo;</em>, bukan &ldquo;aman&rdquo;.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

