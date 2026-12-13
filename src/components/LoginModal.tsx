'use client';

import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (username: string) => void;
}

export function LoginModal({ open, onClose, onSuccess }: LoginModalProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { ok?: boolean; username?: string; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || 'Login gagal.');
      } else {
        setPassword('');
        onSuccess(data.username || username);
        onClose();
      }
    } catch {
      setError('Gagal menghubungi server login.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ModalPortal open={open} onClose={onClose}>
      <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between bg-gradient-to-r from-[#0B3C8C] via-[#1E88E5] to-[#38BDF8] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4" />
            <h2 className="text-sm font-extrabold">Masuk Dispatcher</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-3 kj-scrollbar">
          <p className="text-xs text-slate-600">
            Login diperlukan hanya untuk menambah shipment dan menyimpan log keputusan. Peta dan
            profil paparan tetap terbuka untuk umum.
          </p>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nama Pengguna</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Nama pengguna"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1E88E5] focus:outline-none focus:ring-2 focus:ring-[#1E88E5]/20"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Kata Sandi</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#1E88E5] focus:outline-none focus:ring-2 focus:ring-[#1E88E5]/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-[#0B3C8C] to-[#1E88E5] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
          >
            {loading ? 'Memeriksa...' : 'Masuk'}
          </button>
        </form>
      </div>
    </ModalPortal>
  );
}

