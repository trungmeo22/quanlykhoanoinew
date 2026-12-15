/* Lucian UX/UI Prompt #436 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#436 */
import React, { useEffect, useId, useRef, useState } from 'react';

export interface DeleteConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  requiredPassword?: string;
  passwordLabel?: string;
  passwordPlaceholder?: string;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}

const SCOPED_STYLES = `
.u436-wrap{
  position:fixed;inset:0;z-index:80;
  display:grid;place-items:center;padding:16px;
}
.u436-bg{
  position:fixed;inset:0;
  background:rgba(15,23,42,.48);
  backdrop-filter:blur(2px);
  opacity:1;
  transition:opacity .26s cubic-bezier(.2,.8,.2,1);
}
.u436-wrap.is-pre .u436-bg,
.u436-wrap.is-gone .u436-bg{
  opacity:0;
}
.u436{
  --ux-surface:#FFFFFF;
  --ux-surface-2:#FAF9FE;
  --ux-ink:#0F172A;
  --ux-ink-2:#475569;
  --ux-line:rgba(15,23,42,.08);
  --ux-line-2:rgba(124,58,237,.16);
  --ux-accent:#7C3AED;
  --ux-danger:#E11D48;
  --ux-shadow:rgba(15,23,42,.12);
  --ux-shadow-strong:rgba(15,23,42,.28);
  --ux-ease:cubic-bezier(.2,.8,.2,1);
  position:relative;z-index:1;
  width:min(340px,100%);
  display:grid;place-items:center;
  color:var(--ux-ink);
  -webkit-font-smoothing:antialiased;
  -webkit-tap-highlight-color:transparent;
  letter-spacing:-.01em;
  overflow-wrap:break-word;
}
.dark .u436{
  --ux-surface:#121428;
  --ux-surface-2:#191C36;
  --ux-ink:#F1F5F9;
  --ux-ink-2:#94A3B8;
  --ux-line:rgba(255,255,255,.08);
  --ux-line-2:rgba(255,255,255,.16);
  --ux-accent:#A78BFA;
  --ux-danger:#FB7185;
  --ux-shadow:rgba(0,0,0,.45);
  --ux-shadow-strong:rgba(0,0,0,.72);
}
.u436,.u436 *,.u436 *::before,.u436 *::after{box-sizing:border-box}
.u436 button{font:inherit;color:inherit;cursor:pointer}
.u436 [hidden]{display:none!important}
.u436-d{
  width:min(296px,calc(100vw - 32px));
  padding:22px 22px 20px;
  border-radius:20px;
  background:var(--ux-surface);
  box-shadow:0 0 0 1px var(--ux-line-2),0 28px 56px -24px var(--ux-shadow-strong),0 4px 12px -4px var(--ux-shadow);
  outline:none;
  transition:transform .55s cubic-bezier(.3,1.45,.5,1),opacity .3s var(--ux-ease);
}
.dark .u436-d{
  background:var(--ux-surface-2);
}
.u436.is-gone .u436-d{
  transform:translateY(10px) scale(.92);
  opacity:0;
  transition:transform .32s cubic-bezier(.5,0,.75,0),opacity .26s var(--ux-ease);
}
.u436.is-pre .u436-d{
  transform:translateY(14px) scale(.9);
  opacity:0;
  transition:none;
}
.u436-ic{
  width:60px;height:60px;margin-bottom:16px;border-radius:18px;
  display:grid;place-items:center;
  background:color-mix(in srgb,var(--ux-danger) 12%,transparent);
  color:var(--ux-danger);
}
.u436-ic svg{
  width:38px;height:38px;overflow:visible;fill:none;stroke:currentColor;
  stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;
}
.u436-ic .lid{transform-box:view-box;transform-origin:6px 9.5px}
.u436-ic .bd{transform-box:view-box;transform-origin:16px 27px}
.u436-ic .doc{opacity:0}
.u436-ic .doc path{fill:var(--ux-surface);stroke:currentColor;stroke-width:1.5}
.dark .u436-ic .doc path{fill:var(--ux-surface-2)}
.u436.is-del .u436-ic .lid{animation:u436-lid 1.25s cubic-bezier(.3,1.3,.5,1)}
.u436.is-del .u436-ic .doc{animation:u436-doc 1.25s cubic-bezier(.5,0,.6,1)}
.u436.is-del .u436-ic .bd{animation:u436-bd 1.25s ease-out}
.u436.is-del .u436-ic{animation:u436-tile 1.25s ease-out}
@keyframes u436-lid{
  0%{transform:none}
  22%,58%{transform:rotate(-38deg)}
  74%{transform:rotate(7deg)}
  86%,100%{transform:none}
}
@keyframes u436-doc{
  0%,14%{opacity:0;transform:translateY(-14px) rotate(-8deg)}
  26%{opacity:1;transform:translateY(-12px) rotate(-4deg)}
  52%{opacity:1;transform:translateY(9px) rotate(0)}
  60%,100%{opacity:1;transform:translateY(14px)}
}
@keyframes u436-bd{
  0%,72%{transform:none}
  80%{transform:scale(1.07,.9)}
  90%{transform:scale(.97,1.04)}
  100%{transform:none}
}
@keyframes u436-tile{
  0%,74%{transform:none}
  80%{transform:translateY(2px)}
  90%{transform:translateY(-1px)}
  100%{transform:none}
}
.u436-d h3{margin:0;font-size:17px;font-weight:700;letter-spacing:-.025em;color:var(--ux-ink)}
.u436-d p{margin:6px 0 20px;font-size:13px;line-height:1.55;color:var(--ux-ink-2)}
.u436-d p.has-pw{margin:6px 0 12px}
.u436-pw{margin:0 0 16px}
.u436-pw label{display:block;margin-bottom:6px;font-size:12px;font-weight:600;color:var(--ux-ink-2)}
.u436-pw input{
  width:100%;height:40px;padding:0 12px;border-radius:11px;
  border:1px solid var(--ux-line-2);
  background:var(--ux-surface-2);color:var(--ux-ink);
  font:inherit;font-size:13.5px;outline:none;
  transition:border-color .15s,box-shadow .15s;
}
.dark .u436-pw input{background:#0E1022}
.u436-pw input:focus{
  border-color:var(--ux-accent);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--ux-accent) 18%,transparent);
}
.u436-pw input.is-err{
  border-color:var(--ux-danger);
  box-shadow:0 0 0 3px color-mix(in srgb,var(--ux-danger) 16%,transparent);
}
.u436-pw-err{margin:6px 0 0!important;font-size:12px!important;font-weight:600;color:var(--ux-danger)!important}
.u436-bs{display:flex;gap:8px}
.u436-bs button{
  flex:1;height:42px;border:0;border-radius:12px;font-size:14px;font-weight:650;
  transform:scale(var(--k,1));
  transition:transform .45s cubic-bezier(.34,1.7,.5,1),background-color .15s,opacity .2s;
}
.u436-bs button:active:not([aria-disabled="true"]){--k:.94;transition:transform .1s var(--ux-ease)}
.u436-no{background:transparent;box-shadow:inset 0 0 0 1px var(--ux-line-2);color:var(--ux-ink)}
.u436-no:hover:not([aria-disabled="true"]){background:color-mix(in srgb,var(--ux-ink) 6%,transparent)}
.u436-ok{background:#D9304A;color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.16)}
.dark .u436-ok{background:#E5484D}
.u436-ok:hover:not([aria-disabled="true"]){background:#C2253E}
.dark .u436-ok:hover:not([aria-disabled="true"]){background:#EC5D61}
.u436-bs button[aria-disabled="true"]{cursor:default}
.u436-no[aria-disabled="true"]{opacity:.45}
.u436 .u436-no:focus-visible{outline:2px solid var(--ux-accent);outline-offset:2px}
.u436 .u436-ok:focus-visible{outline:2px solid #D9304A;outline-offset:2px}
.dark .u436 .u436-ok:focus-visible{outline-color:#FF8A93}
.u436-live{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (prefers-reduced-motion:reduce){
  .u436-bg,.u436,.u436 *,.u436 *::before,.u436 *::after{
    animation-duration:.001ms!important;animation-iteration-count:1!important;
    transition-duration:.001ms!important;scroll-behavior:auto!important;
  }
}
`;

export default function DeleteConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Xóa',
  cancelLabel = 'Hủy',
  requiredPassword,
  passwordLabel = 'Mật khẩu app',
  passwordPlaceholder = 'Nhập mật khẩu app...',
  onConfirm,
  onClose,
}: DeleteConfirmDialogProps) {
  const uid = useId().replace(/:/g, '');
  const titleId = `u436-${uid}-t`;
  const descId = `u436-${uid}-p`;
  const clipId = `u436-${uid}-c`;
  const pwId = `u436-${uid}-pw`;

  const [phase, setPhase] = useState<'pre' | 'idle' | 'del' | 'gone'>('pre');
  const [busy, setBusy] = useState(false);
  const [liveText, setLiveText] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const passwordInputRef = useRef<HTMLInputElement>(null);
  const noBtnRef = useRef<HTMLButtonElement>(null);
  const okBtnRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearTimers();
    };
  }, []);

  useEffect(() => {
    if (!open) {
      clearTimers();
      setBusy(false);
      setLiveText('');
      setPasswordInput('');
      setPasswordError('');
      setPhase('pre');
      return;
    }

    prevFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setBusy(false);
    setLiveText('');
    setPasswordInput('');
    setPasswordError('');
    setPhase('pre');

    const raf = window.requestAnimationFrame(() => {
      if (!mountedRef.current) return;
      void dialogRef.current?.offsetWidth;
      setPhase('idle');
      if (requiredPassword !== undefined) {
        passwordInputRef.current?.focus({ preventScroll: true });
      } else {
        noBtnRef.current?.focus({ preventScroll: true });
      }
    });

    return () => {
      window.cancelAnimationFrame(raf);
      clearTimers();
    };
  }, [open, requiredPassword]);

  if (!open) return null;

  const isReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
  };

  const restoreFocusAndClose = () => {
    const prev = prevFocusRef.current;
    onClose();
    if (prev && prev.isConnected) {
      window.requestAnimationFrame(() => {
        prev.focus({ preventScroll: true });
      });
    }
  };

  const handleCancel = () => {
    if (busy || phase === 'gone') return;
    setBusy(true);
    setPhase('gone');
    schedule(restoreFocusAndClose, isReducedMotion() ? 60 : 320);
  };

  const handleDelete = async () => {
    if (busy || phase === 'gone') return;
    if (requiredPassword !== undefined && passwordInput.trim() !== requiredPassword) {
      setPasswordError('Mật khẩu app không chính xác.');
      passwordInputRef.current?.focus({ preventScroll: true });
      return;
    }
    setPasswordError('');
    setBusy(true);
    setPhase('del');

    const rm = isReducedMotion();
    const animPromise = new Promise<void>((resolve) => {
      schedule(resolve, rm ? 120 : 1280);
    });

    try {
      await Promise.all([Promise.resolve(onConfirm()), animPromise]);
      if (!mountedRef.current) return;
      setLiveText('Đã xóa');
      setPhase('gone');
      schedule(restoreFocusAndClose, rm ? 60 : 320);
    } catch {
      if (!mountedRef.current) return;
      setBusy(false);
      setPhase('idle');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && !busy && phase !== 'gone') {
      e.preventDefault();
      e.stopPropagation();
      handleCancel();
      return;
    }
    if (e.key === 'Tab' && dialogRef.current) {
      const focusables = [
        ...(requiredPassword !== undefined ? [passwordInputRef.current] : []),
        noBtnRef.current,
        okBtnRef.current,
      ].filter((el): el is HTMLInputElement | HTMLButtonElement => Boolean(el && !el.disabled));
      if (focusables.length === 0) return;

      const active = document.activeElement;
      const idx = focusables.indexOf(active as HTMLInputElement | HTMLButtonElement);
      if (idx === -1) {
        e.preventDefault();
        focusables[0].focus({ preventScroll: true });
      } else if (e.shiftKey && idx === 0) {
        e.preventDefault();
        focusables[focusables.length - 1].focus({ preventScroll: true });
      } else if (!e.shiftKey && idx === focusables.length - 1) {
        e.preventDefault();
        focusables[0].focus({ preventScroll: true });
      }
    }
  };

  const wrapStateClass = phase === 'pre' ? 'is-pre' : phase === 'gone' ? 'is-gone' : '';
  const rootStateClass =
    phase === 'pre'
      ? 'is-pre'
      : phase === 'del'
        ? 'is-del'
        : phase === 'gone'
          ? 'is-gone'
          : '';

  return (
    <div
      className={`u436-wrap ${wrapStateClass}`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={handleKeyDown}
    >
      <style>{SCOPED_STYLES}</style>
      <div className="u436-bg" onClick={handleCancel} aria-hidden="true" />
      <div className={`u436 ${rootStateClass}`}>
        <div
          ref={dialogRef}
          className="u436-d"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descId}
          tabIndex={-1}
        >
          <div className="u436-ic" aria-hidden="true">
            <svg viewBox="0 0 32 32">
              <defs>
                <clipPath id={clipId}>
                  <rect x="-10" y="-30" width="52" height="40.5" />
                </clipPath>
              </defs>
              <g clipPath={`url(#${clipId})`}>
                <g className="doc">
                  <path d="M12.5 -1.5h5l3 3v8h-8z" />
                  <path d="M14.5 3.5h3.5M14.5 6h3.5" strokeWidth="1.2" />
                </g>
              </g>
              <g className="lid">
                <path d="M5.5 9.5h21" />
                <path d="M12.5 9V7a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 19.5 7v2" />
              </g>
              <g className="bd">
                <path d="M8 10.5l1.3 14.6a2.4 2.4 0 0 0 2.4 2.2h8.6a2.4 2.4 0 0 0 2.4-2.2L24 10.5" />
                <path d="M13.5 15v7.5M18.5 15v7.5" />
              </g>
            </svg>
          </div>
          <h3 id={titleId}>{title}</h3>
          <p id={descId} className={requiredPassword !== undefined ? 'has-pw' : undefined}>
            {description}
          </p>
          {requiredPassword !== undefined && (
            <div className="u436-pw">
              <label htmlFor={pwId}>{passwordLabel}</label>
              <input
                ref={passwordInputRef}
                id={pwId}
                type="password"
                autoComplete="off"
                disabled={busy}
                value={passwordInput}
                placeholder={passwordPlaceholder}
                className={passwordError ? 'is-err' : undefined}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  if (passwordError) setPasswordError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleDelete();
                  }
                }}
              />
              {passwordError && <p className="u436-pw-err">{passwordError}</p>}
            </div>
          )}
          <div className="u436-bs">
            <button
              ref={noBtnRef}
              type="button"
              className="u436-no"
              aria-disabled={busy ? 'true' : undefined}
              onClick={handleCancel}
            >
              {cancelLabel}
            </button>
            <button
              ref={okBtnRef}
              type="button"
              className="u436-ok"
              aria-disabled={busy ? 'true' : undefined}
              onClick={handleDelete}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
        <p className="u436-live" role="status">
          {liveText}
        </p>
      </div>
    </div>
  );
}
