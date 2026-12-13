'use client';

import React from 'react';
import {
  Activity,
  AlertTriangle,
  ExternalLink,
  Flame,
  Info,
  Layers,
  MapPin,
  Mountain,
  X,
} from 'lucide-react';
import {
  RISK_META,
  VOLCANO_LEVEL_TEXT,
  formatIsoToWib,
  formatKmRange,
} from '@/lib/format';
import type {
  EarthquakeItem,
  EndpointMeta,
  GroundMovementItem,
  SegmentEvaluation,
  VolcanoListItem,
  VolcanoVarItem,
} from '@/lib/types';

export type SelectedDetail =
  | { kind: 'segment'; segment: SegmentEvaluation }
  | { kind: 'volcano'; volcano: VolcanoListItem; varItem: VolcanoVarItem | null }
  | { kind: 'earthquake'; earthquake: EarthquakeItem }
  | { kind: 'ground_movement'; gm: GroundMovementItem }
  | {
      kind: 'wms_info';
      layer: string;
      lat: number;
      lng: number;
      fetchedAt: string;
      raw?: unknown;
      text?: string;
      error?: string;
    };

interface DetailPanelProps {
  detail: SelectedDetail;
  metas: Record<'volcano_list' | 'volcano_var' | 'earthquake' | 'ground_movement', EndpointMeta>;
  onClose: () => void;
}

function SourceFooter({
  publishedAt,
  fetchedAt,
  sourceUrl,
  isStale,
}: {
  publishedAt?: string | null;
  fetchedAt?: string | null;
  sourceUrl?: string | null;
  isStale?: boolean;
}) {
  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 space-y-1">
      <div className="font-bold text-slate-800">
        Sumber: MAGMA Indonesia, PVMBG. Bukan kanal peringatan resmi PVMBG.
      </div>
      <div>Waktu terbit: {publishedAt || 'tidak tersedia'}</div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span>Waktu pengambilan: {formatIsoToWib(fetchedAt)}</span>
        {isStale && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-300">
            Bukan data terkini
          </span>
        )}
      </div>
      {sourceUrl && (
        <div>
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#1E88E5] hover:underline"
          >
            <span>Buka tautan sumber MAGMA</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}
      <p className="pt-1 text-[10px] leading-relaxed text-slate-500 border-t border-slate-200">
        Disclaimer: KawalJalur tidak memprediksi bencana. Informasi status resmi tetap mengacu
        pada PVMBG / MAGMA Indonesia.
      </p>
    </div>
  );
}

function MagmaPhoto({
  src,
  alt,
  dateLabel,
}: {
  src: string | null | undefined;
  alt: string;
  dateLabel: string;
}) {
  if (!src) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-500">
        Foto tidak tersedia
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="max-h-48 w-full object-cover" />
      <div className="p-2 text-[10px] text-slate-600 space-y-0.5 bg-white border-t border-slate-200">
        <div className="font-semibold text-slate-700">
          Sumber foto: MAGMA Indonesia, PVMBG · Tanggal: {dateLabel || 'tidak tersedia'}
        </div>
        <div className="text-amber-700 font-medium">
          Keterangan: Ini foto dokumentasi/pengamatan MAGMA, bukan kondisi jalan saat ini.
        </div>
      </div>
    </div>
  );
}

export function DetailPanel({ detail, metas, onClose }: DetailPanelProps) {
  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          {detail.kind === 'segment' && <MapPin className="h-4 w-4 shrink-0 text-[#1E88E5]" />}
          {detail.kind === 'volcano' && <Flame className="h-4 w-4 shrink-0 text-red-600" />}
          {detail.kind === 'earthquake' && <Activity className="h-4 w-4 shrink-0 text-purple-600" />}
          {detail.kind === 'ground_movement' && (
            <Mountain className="h-4 w-4 shrink-0 text-amber-600" />
          )}
          {detail.kind === 'wms_info' && <Layers className="h-4 w-4 shrink-0 text-[#0B3C8C]" />}
          <h3 className="truncate text-sm font-extrabold text-slate-900">
            {detail.kind === 'segment' &&
              `Detail Segmen ${formatKmRange(detail.segment.kmStart, detail.segment.kmEnd)}`}
            {detail.kind === 'volcano' && `Gunung Api ${detail.volcano.ga_nama_gapi}`}
            {detail.kind === 'earthquake' && 'Detail Kajian Gempa Bumi'}
            {detail.kind === 'ground_movement' && 'Detail Tanggapan Gerakan Tanah'}
            {detail.kind === 'wms_info' && 'Info Fitur Layer WMS'}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
          aria-label="Tutup panel detail"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 text-xs text-slate-700 space-y-3 kj-scrollbar">
        {detail.kind === 'segment' && (() => {
          const seg = detail.segment;
          const rm = RISK_META[seg.label];
          const z = seg.zoneData;
          return (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${rm.bgClass} ${rm.textClass} ${rm.borderClass}`}
                >
                  <span className={`h-2 w-2 rounded-full ${rm.dotClass}`} />
                  {rm.label}
                </span>
                <span className="text-[11px] text-slate-500">
                  Titik sampel: {seg.sampleLat.toFixed(5)}, {seg.sampleLng.toFixed(5)}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                <div className="font-bold text-slate-900">Alasan Klasifikasi Internal</div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {seg.reasons.map((r, idx) => (
                    <li key={idx}>{r}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-2">
                <div className="font-bold text-slate-900">Hasil Cek Zona di Titik Sampel</div>
                {z ? (
                  <div className="space-y-1.5 text-[11px]">
                    <div>
                      <span className="font-semibold text-slate-800">Wilayah:</span>{' '}
                      {z.kab_kota || 'tidak tersedia'}, {z.provinsi || 'tidak tersedia'}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Zona Gunung Api (KRB):</span>{' '}
                      {z.volcano ? (
                        <span>
                          {z.volcano.namobj || 'tidak tersedia'} (KRB {z.volcano.indga ?? 'tidak tersedia'}
                          {seg.matchedVolcano
                            ? ` · ${VOLCANO_LEVEL_TEXT[seg.matchedVolcano.status] || `Level ${seg.matchedVolcano.status}`}`
                            : ' · tidak ditemukan di daftar aktif MAGMA'}
                          ) : {z.volcano.remark || 'tidak tersedia'}
                        </span>
                      ) : (
                        <span className="italic text-slate-500">
                          tidak ada zona terdata di titik sampel
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">
                        Volcano Advisory (bukan KRB, informasi):
                      </span>{' '}
                      {z.volcano_advisory ? (
                        <span>
                          {z.volcano_advisory.namobj || 'Pemodelan'}:{' '}
                          {z.volcano_advisory.remark || 'tidak tersedia'}
                        </span>
                      ) : (
                        <span className="italic text-slate-500">
                          tidak ada zona terdata di titik sampel
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Kerentanan Gerakan Tanah:</span>{' '}
                      {z.ground_movement ? (
                        <span>
                          Unsur {z.ground_movement.unsur || 'tidak tersedia'} ({z.ground_movement.wilayah || 'tidak tersedia'}):{' '}
                          {z.ground_movement.keterangan || 'tidak tersedia'}
                        </span>
                      ) : (
                        <span className="italic text-slate-500">
                          tidak ada zona terdata di titik sampel
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Zona Gempa (informasi):</span>{' '}
                      {z.earthquake ? (
                        <span>
                          {z.earthquake.kelas || 'tidak tersedia'} ({z.earthquake.namobj || 'tidak tersedia'})
                        </span>
                      ) : (
                        <span className="italic text-slate-500">
                          tidak ada zona terdata di titik sampel
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">Zona Tsunami (informasi):</span>{' '}
                      {z.tsunami ? (
                        <span>
                          {z.tsunami.unsur || 'Terdata'} ({z.tsunami.wilayah || 'tidak tersedia'})
                        </span>
                      ) : (
                        <span className="italic text-slate-500">
                          tidak ada zona terdata di titik sampel
                        </span>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="text-amber-700 font-medium">
                    Data zona belum tersedia atau gagal diambil untuk titik ini.
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                <div className="font-bold text-slate-900">
                  Jarak ke Kejadian (30 Hari Terakhir, Radius ≤ 10 km)
                </div>
                {seg.nearbyIncidents.length > 0 ? (
                  <ul className="space-y-1.5">
                    {seg.nearbyIncidents.map((inc) => (
                      <li key={inc.id} className="rounded-lg bg-orange-50/70 p-2 border border-orange-100">
                        <div className="font-bold text-orange-900">
                          {inc.distanceKm} km · {inc.type === 'earthquake' ? 'Gempa Bumi' : 'Gerakan Tanah'}
                        </div>
                        <div className="text-slate-800">{inc.title}</div>
                        <div className="text-[11px] text-slate-500">
                          Waktu: {inc.eventTime} {inc.timeZone} ({inc.daysAgo} hari lalu)
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500">
                    Tidak ada laporan gempa bumi atau gerakan tanah dalam 30 hari terakhir pada radius 10 km dari titik sampel.
                  </p>
                )}
              </div>

              <SourceFooter
                publishedAt={seg.zoneFetchedAt ? formatIsoToWib(seg.zoneFetchedAt) : 'tidak tersedia'}
                fetchedAt={metas.volcano_list.fetchedAt || seg.zoneFetchedAt}
                isStale={metas.volcano_list.stale || metas.volcano_list.expired}
                sourceUrl="https://magma.esdm.go.id/"
              />
            </>
          );
        })()}

        {detail.kind === 'volcano' && (() => {
          const v = detail.volcano;
          const vr = detail.varItem;
          const lt = vr?.laporan_terakhir;
          const levelText = VOLCANO_LEVEL_TEXT[v.ga_status] || `Level ${v.ga_status}`;
          return (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white">
                  {levelText}
                </span>
                <span className="text-[11px] text-slate-500">
                  Kode: {v.ga_code} · Elevasi: {v.ga_elev_gapi} mdpl
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                <div>
                  <span className="font-bold text-slate-800">Lokasi:</span> {v.ga_kab_gapi}, {v.ga_prov_gapi}
                </div>
                <div>
                  <span className="font-bold text-slate-800">Status berlaku sejak:</span>{' '}
                  {v.since?.date || 'tidak tersedia'} ({v.since?.timezone || 'WIB'})
                </div>
                <div>
                  <span className="font-bold text-slate-800">Koordinat:</span> {v.ga_lat_gapi}, {v.ga_lon_gapi}
                </div>
              </div>

              <MagmaPhoto
                src={lt?.visual?.foto}
                alt={`Pengamatan visual ${v.ga_nama_gapi}`}
                dateLabel={lt?.tanggal || 'tidak tersedia'}
              />

              <div className="space-y-2">
                <div>
                  <div className="font-bold text-slate-900 mb-0.5">Pengamatan Visual</div>
                  <p className="leading-relaxed text-slate-700">
                    {lt?.visual?.deskripsi || 'tidak tersedia'}
                  </p>
                  {lt?.visual?.lainnya && (
                    <p className="mt-1 text-slate-600">{lt.visual.lainnya}</p>
                  )}
                </div>

                <div>
                  <div className="font-bold text-slate-900 mb-0.5">Kegempaan</div>
                  {lt?.gempa?.deskripsi && lt.gempa.deskripsi.length > 0 ? (
                    <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                      {lt.gempa.deskripsi.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-500">tidak tersedia</p>
                  )}
                </div>

                <div>
                  <div className="font-bold text-slate-900 mb-0.5">Rekomendasi Resmi PVMBG</div>
                  <p className="whitespace-pre-line leading-relaxed text-slate-700">
                    {lt?.rekomendasi || 'tidak tersedia'}
                  </p>
                </div>
              </div>

              <SourceFooter
                publishedAt={lt?.tanggal || v.since?.date || 'tidak tersedia'}
                fetchedAt={metas.volcano_var.fetchedAt || metas.volcano_list.fetchedAt}
                isStale={
                  metas.volcano_var.stale ||
                  metas.volcano_var.expired ||
                  metas.volcano_list.stale ||
                  metas.volcano_list.expired
                }
                sourceUrl={vr?.share?.url || 'https://magma.esdm.go.id/v1/gunung-api/tingkat-aktivitas'}
              />
            </>
          );
        })()}

        {detail.kind === 'earthquake' && (() => {
          const eq = detail.earthquake;
          return (
            <>
              <div className="text-sm font-bold text-slate-900 leading-snug">{eq.judul}</div>
              <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Waktu Kejadian</span>
                  <span className="font-bold text-slate-900">
                    {eq.local_datetime || eq.date || 'tidak tersedia'} {eq.time_zone || eq.zone || ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Magnitudo / Kedalaman</span>
                  <span className="font-bold text-slate-900">
                    M {eq.magnitude} · {eq.kedalaman} km
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Lokasi / Kota Terdekat</span>
                  <span className="font-semibold text-slate-800">
                    {eq.lokasi || 'tidak tersedia'} ({eq.kota_terdekat || 'tidak tersedia'})
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Intensitas / Tsunami</span>
                  <span className="font-semibold text-slate-800">
                    {eq.intensitas || 'tidak tersedia'} ·{' '}
                    {eq.berpotensi_tsunami ? 'Berpotensi Tsunami' : 'Tidak Berpotensi Tsunami'}
                  </span>
                </div>
              </div>

              <MagmaPhoto
                src={eq.thumbnail}
                alt={eq.judul}
                dateLabel={eq.local_datetime || eq.date}
              />

              <div>
                <div className="font-bold text-slate-900 mb-1">Deskripsi Analisis Geologi</div>
                {eq.deskripsi ? (
                  <div
                    className="prose prose-xs max-w-none text-slate-700 space-y-1.5"
                    dangerouslySetInnerHTML={{ __html: eq.deskripsi }}
                  />
                ) : (
                  <p className="text-slate-500">tidak tersedia</p>
                )}
              </div>

              <div>
                <div className="font-bold text-slate-900 mb-1">Rekomendasi</div>
                {eq.rekomendasi ? (
                  <div
                    className="prose prose-xs max-w-none text-slate-700 space-y-1.5"
                    dangerouslySetInnerHTML={{ __html: eq.rekomendasi }}
                  />
                ) : (
                  <p className="text-slate-500">tidak tersedia</p>
                )}
              </div>

              <SourceFooter
                publishedAt={`${eq.local_datetime || eq.date || 'tidak tersedia'} ${eq.time_zone || ''}`}
                fetchedAt={metas.earthquake.fetchedAt}
                isStale={metas.earthquake.stale || metas.earthquake.expired}
                sourceUrl={eq.share?.url || 'https://vsi.esdm.go.id/kajian-kejadian'}
              />
            </>
          );
        })()}

        {detail.kind === 'ground_movement' && (() => {
          const gm = detail.gm;
          return (
            <>
              <div className="text-sm font-bold text-slate-900 leading-snug">{gm.judul}</div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1 text-[11px]">
                <div>
                  <span className="font-bold text-slate-800">Waktu:</span>{' '}
                  {gm.local_datetime || 'tidak tersedia'} {gm.time_zone || ''}
                </div>
                <div>
                  <span className="font-bold text-slate-800">Wilayah:</span>{' '}
                  {[gm.kelurahan, gm.kecamatan, gm.kabupaten_kota, gm.provinsi]
                    .filter(Boolean)
                    .join(', ') || 'tidak tersedia'}
                </div>
                <div>
                  <span className="font-bold text-slate-800">Diperbarui:</span>{' '}
                  {gm.updated_at || 'tidak tersedia'}
                </div>
              </div>

              <MagmaPhoto src={gm.thumbnail} alt={gm.judul} dateLabel={gm.local_datetime} />

              <div>
                <div className="font-bold text-slate-900 mb-0.5">Deskripsi</div>
                <p className="leading-relaxed text-slate-700">{gm.deskripsi || 'tidak tersedia'}</p>
              </div>
              <div>
                <div className="font-bold text-slate-900 mb-0.5">Kerentanan</div>
                <p className="leading-relaxed text-slate-700">{gm.kerentanan || 'tidak tersedia'}</p>
              </div>
              <div>
                <div className="font-bold text-slate-900 mb-0.5">Rekomendasi</div>
                <p className="leading-relaxed text-slate-700">{gm.rekomendasi || 'tidak tersedia'}</p>
              </div>

              <SourceFooter
                publishedAt={`${gm.local_datetime || 'tidak tersedia'} ${gm.time_zone || ''}`}
                fetchedAt={metas.ground_movement.fetchedAt}
                isStale={metas.ground_movement.stale || metas.ground_movement.expired}
                sourceUrl={gm.share?.url || 'https://vsi.esdm.go.id/tanggapan-kejadian'}
              />
            </>
          );
        })()}

        {detail.kind === 'wms_info' && (
          <>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1 text-[11px]">
              <div>
                <span className="font-bold text-slate-800">Layer:</span> <code>{detail.layer}</code>
              </div>
              <div>
                <span className="font-bold text-slate-800">Titik klik:</span>{' '}
                {detail.lat.toFixed(5)}, {detail.lng.toFixed(5)}
              </div>
            </div>

            {detail.error ? (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>{detail.error}</div>
              </div>
            ) : detail.raw ? (
              <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-3 text-[11px] text-slate-100">
                {JSON.stringify(detail.raw, null, 2)}
              </pre>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 whitespace-pre-wrap text-[11px]">
                {detail.text || 'Tidak ada fitur yang terdeteksi di titik ini.'}
              </div>
            )}

            <div className="flex items-start gap-1.5 text-[11px] text-slate-500">
              <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                Label segmen KawalJalur tetap dihitung dari cek zona per titik (my-location), bukan
                dari warna tile WMS.
              </span>
            </div>

            <SourceFooter
              publishedAt="Layer WMS publik MAGMA"
              fetchedAt={detail.fetchedAt}
              sourceUrl="https://vsi.esdm.go.id/data/api/public/geohazard/map-layer/wms"
            />
          </>
        )}
      </div>
    </div>
  );
}

