import React, { useEffect, useState } from 'react';
import { Check, Fingerprint, KeyRound, ShieldAlert, X } from 'lucide-react';
import type { PermissionActionRequest } from '../types';
import { authenticateSensitiveAction } from '../utils/androidBridge';

export const PermissionAuthModal: React.FC<{
  request: PermissionActionRequest | null;
  configuredPin: string;
  onClose: () => void;
}> = ({ request, configuredPin, onClose }) => {
  const [pin, setPin] = useState('');
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    setPin('');
    setErrorMsg('');
    if (!request?.requiresAuth) {
      setBiometricSupported(false);
      return;
    }
    if (typeof window !== 'undefined' && 'PublicKeyCredential' in window) {
      void PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        .then((ok) => setBiometricSupported(Boolean(ok)))
        .catch(() => setBiometricSupported(false));
    }
  }, [request]);

  if (!request) return null;

  const handleConfirm = async (useBiometricBypass = false) => {
    setErrorMsg('');
    if (request.requiresAuth) {
      setVerifying(true);
      const auth = await authenticateSensitiveAction(
        useBiometricBypass ? 'BIOMETRIC_OK' : pin,
        configuredPin,
        useBiometricBypass
      );
      setVerifying(false);
      if (!auth.ok) {
        setErrorMsg(auth.reason || 'Authentication failed. Try again.');
        return;
      }
    }
    const cb = request.onApprove;
    onClose();
    await cb();
  };

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="perm-modal-title"
    >
      <div className="glass-panel-strong rounded-3xl max-w-md w-full p-5 sm:p-6 text-white shadow-2xl border border-white/25 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/25 border border-amber-300/35 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-amber-200" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-amber-200/90 font-semibold">
                Explicit Permission Required
              </p>
              <h3 id="perm-modal-title" className="font-display text-lg font-semibold text-white">
                {request.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
            aria-label="Deny and close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-white/80 leading-relaxed">{request.description}</p>

        {request.details && request.details.length > 0 && (
          <div className="rounded-2xl bg-black/35 border border-white/12 p-3 space-y-1.5">
            {request.details.map((d) => (
              <div key={d.label} className="flex items-start justify-between gap-3 text-xs">
                <span className="text-white/55 shrink-0">{d.label}</span>
                <span className="text-white/95 font-medium text-right break-all">{d.value}</span>
              </div>
            ))}
          </div>
        )}

        {request.requiresAuth && (
          <div className="rounded-2xl bg-sky-500/12 border border-sky-300/25 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-sky-100 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                Verify Device PIN (default: {configuredPin || '1234'})
              </label>
              {biometricSupported && (
                <button
                  type="button"
                  onClick={() => void handleConfirm(true)}
                  className="px-2.5 py-1 rounded-lg bg-sky-500/30 hover:bg-sky-500/45 border border-sky-200/30 text-[11px] font-medium text-white flex items-center gap-1 cursor-pointer"
                >
                  <Fingerprint className="w-3.5 h-3.5" />
                  Device Biometric
                </button>
              )}
            </div>
            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleConfirm(false);
              }}
              placeholder="Enter security PIN"
              autoFocus
              className="w-full bg-black/45 border border-white/20 rounded-xl px-3.5 py-2.5 text-sm text-white tracking-widest placeholder:tracking-normal placeholder:text-white/45 focus:outline-none focus:border-sky-400"
            />
            {errorMsg && <p className="text-xs text-rose-300 font-medium">{errorMsg}</p>}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/18 text-xs font-medium text-white/90 cursor-pointer min-h-[44px]"
          >
            Deny
          </button>
          <button
            type="button"
            disabled={verifying}
            onClick={() => void handleConfirm(false)}
            className="px-5 py-2.5 rounded-xl accent-bg hover:brightness-110 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer min-h-[44px] disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            {verifying ? 'Verifying...' : `Allow · ${request.targetLabel}`}
          </button>
        </div>
      </div>
    </div>
  );
};
