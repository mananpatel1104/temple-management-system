import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { isProduction } from '@config/env';
import { useLanguage } from '@app/providers/LanguageProvider';
import { functionsClient } from '@shared/lib/functionsClient';
import { getVerifiedAuthClient } from './verifiedAuthClient';

type OwnerStatus = { owner: boolean; googleSession: boolean; mfaVerified: boolean };
type FactorSummary = { id: string; friendly_name?: string };
type Enrollment = { id: string; qr: string; secret: string };
const button = 'w-full rounded-xl border border-black/15 px-4 py-3 text-app-sm font-semibold text-text-primary dark:border-white/15 disabled:opacity-50';

export function OwnerSecurityPanel({ session }: { session: Session }) {
  const { t } = useLanguage();
  const token = session.access_token;
  const [status, setStatus] = useState<{ token: string; result: OwnerStatus | null } | null>(null);
  const [factors, setFactors] = useState<FactorSummary[] | null>(null);
  const [factorId, setFactorId] = useState('');
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [checkedToken, setCheckedToken] = useState('');
  const [retry, setRetry] = useState(0);
  const result = status?.token === token ? status.result : null;

  useEffect(() => {
    let active = true;
    functionsClient.post<OwnerStatus>('owner-access', { action: 'status' }, token).then(
      result => { if (active) setStatus({ token, result }); },
      () => { if (active) setStatus({ token, result: null }); },
    );
    return () => { active = false; };
  }, [token, retry]);

  useEffect(() => {
    let active = true;
    if (!result?.googleSession) return;
    getVerifiedAuthClient().auth.mfa.listFactors().then(({ data, error }) => {
      if (!active) return;
      if (error) { setFactors(null); setFailed(true); return; }
      const verified = data.totp.filter(factor => factor.status === 'verified');
      setFactors(verified);
      setFactorId(previous => verified.some(f => f.id === previous) ? previous : verified[0]?.id ?? '');
    }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [result, retry]);

  const execute = async (task: () => Promise<void>) => {
    setBusy(true); setFailed(false);
    try { await task(); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };
  const enroll = () => void execute(async () => {
    const { data, error } = await getVerifiedAuthClient().auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Heranj temple ' + new Date().toISOString(),
    });
    if (error || !data?.totp) throw error || new Error('Enrollment unavailable');
    // SDK returns an SVG data URL; do not inject raw SVG markup into the DOM.
    if (!data.totp.qr_code.startsWith('data:image/svg+xml')) throw new Error('Unexpected QR format');
    setEnrollment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setCode('');
  });
  const verify = (event: FormEvent) => {
    event.preventDefault();
    void execute(async () => {
      const selected = enrollment?.id || factorId;
      if (!selected || !/^\d{6}$/.test(code)) throw new Error('Invalid code');
      const { error } = await getVerifiedAuthClient().auth.mfa.challengeAndVerify({ factorId: selected, code });
      setCode('');
      if (error) throw error;
      setEnrollment(null);
      setRetry(n => n + 1);
      // The SDK emits a session update. Never mark access granted locally:
      // the next server status/check call must verify the new token.
    });
  };

  if (!status || status.token !== token) return null;
  if (!result) return <button className={button} onClick={() => setRetry(n => n + 1)}>{t('owner.retry')}</button>;
  if (!result.owner) return null;
  return (
    <section className="space-y-3 rounded-2xl border border-saffron/50 p-4" aria-label={t(isProduction?'owner.productionTitle':'owner.title')}>
      <h2 className="font-semibold">{t(isProduction?'owner.productionTitle':'owner.title')}</h2>
      <p className="text-app-sm text-text-secondary">{t(isProduction?'owner.production':'owner.preview')}</p>
      {!result.googleSession ? <p role="status">{t('owner.googleRequired')}</p> : <>
        {result.mfaVerified ? <>
          <p className="text-app-sm font-semibold" role="status">{t('owner.verified')}</p>
          <button className={button} disabled={busy || !!enrollment} onClick={() => void execute(async () => {
            setCheckedToken('');
            const check = await functionsClient.post<{ accessGranted: boolean }>('owner-access', { action: 'check' }, token);
            if (check.accessGranted !== true) throw new Error('Access denied');
            setCheckedToken(token);
          })}>{t('owner.check')}</button>
          {checkedToken === token && <p role="status" className="text-app-sm">{t('owner.granted')}</p>}
          <Link to="/administrator" className={button+' block text-center'}>{t('admin.open')}</Link>
        </> : <p className="text-app-sm">{t('owner.required')}</p>}
        {factors === null ? <button className={button} disabled={busy} onClick={() => setRetry(n => n + 1)}>{t('owner.loadFactors')}</button> : <>
          {!enrollment && (factors.length === 0 || result.mfaVerified) &&
            <button className={button} disabled={busy} onClick={enroll}>{t(factors.length === 0 ? 'owner.enroll' : 'owner.backup')}</button>}
          {enrollment && <>
            <p className="text-app-sm">{t('owner.scan')}</p>
            <img className="mx-auto h-44 w-44 rounded-lg bg-white p-2" src={enrollment.qr} alt={t('owner.qr')} />
            <details className="text-app-sm"><summary>{t('owner.manual')}</summary><p className="break-all font-mono">{enrollment.secret}</p></details>
            <button className={button} disabled={busy} onClick={() => void execute(async () => {
              const { error } = await getVerifiedAuthClient().auth.mfa.unenroll({ factorId: enrollment.id });
              if (error) throw error;
              setEnrollment(null); setCode('');
            })}>{t('common.cancel')}</button>
          </>}
          {(enrollment || (!result.mfaVerified && factors.length > 0)) && <form onSubmit={verify} className="space-y-3">
            {!enrollment && <label className="block text-app-sm">{t('owner.factor')}
              <select className="mt-1 w-full rounded-lg border border-black/15 bg-surface-light p-2 dark:bg-surface-dark" value={factorId} onChange={e => setFactorId(e.target.value)}>
                {factors.map((factor, index) => <option key={factor.id} value={factor.id}>{factor.friendly_name || (index + 1)}</option>)}
              </select></label>}
            <label className="block text-app-sm">{t('owner.code')}
              <input className="mt-1 w-full rounded-lg border border-black/15 bg-surface-light px-4 py-3 dark:bg-surface-dark" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} pattern="[0-9]{6}" required />
            </label>
            <button className={button} disabled={busy || code.length !== 6}>{t('owner.verify')}</button>
          </form>}
          {result.mfaVerified && <p className="text-app-sm text-text-secondary">{t('owner.recovery')}</p>}
        </>}
      </>}
      {failed && <p role="alert" className="text-app-sm text-danger">{t('owner.error')}</p>}
    </section>
  );
}
