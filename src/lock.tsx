import { useEffect, useState } from 'react';
import { Logo } from './App';

const PIN_KEY = 'debtstrike.pin';
async function hash(pin: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('debtstrike:' + pin));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export const hasPin = () => { try { return !!localStorage.getItem(PIN_KEY); } catch { return false; } };
export async function setPin(pin: string | null) { try { if (pin) localStorage.setItem(PIN_KEY, await hash(pin)); else localStorage.removeItem(PIN_KEY); } catch { /* ignore */ } }
async function checkPin(pin: string) { try { return localStorage.getItem(PIN_KEY) === await hash(pin); } catch { return true; } }

/** Locks the app when a PIN is set (on open, and after 2 minutes in the background). */
export function useLock() {
  const [locked, setLocked] = useState(hasPin);
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => { if (document.hidden) hiddenAt = Date.now(); else if (hasPin() && hiddenAt && Date.now() - hiddenAt > 120000) setLocked(true); };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  return { locked, unlock: () => setLocked(false) };
}

export function LockScreen({ onUnlock, onForgot }: { onUnlock: () => void; onForgot: () => void }) {
  const [pin, setPinV] = useState('');
  const [bad, setBad] = useState(false);
  const press = async (d: string) => {
    const p = (pin + d).slice(0, 4); setPinV(p); setBad(false);
    if (p.length === 4) { if (await checkPin(p)) onUnlock(); else { setBad(true); setTimeout(() => setPinV(''), 350); } }
  };
  return (
    <main className="app narrow lock">
      <div className="col" style={{ alignItems: 'center', gap: 14, marginTop: 50 }}>
        <Logo size={56} />
        <div className="display" style={{ fontSize: 24, fontWeight: 700 }}>Enter your PIN</div>
        <div className="pin-dots" aria-label={`${pin.length} of 4 digits`}>{[0, 1, 2, 3].map(i => <i key={i} data-on={i < pin.length || undefined} data-bad={bad || undefined} />)}</div>
        {bad && <div className="small" style={{ color: 'var(--neg)' }} role="alert">Wrong PIN, try again.</div>}
        <div className="pin-pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) => k === '' ? <span key={i} /> :
            <button key={i} type="button" aria-label={k === '⌫' ? 'Delete' : k} onClick={() => k === '⌫' ? setPinV(pin.slice(0, -1)) : press(k)}>{k}</button>)}
        </div>
        <button type="button" className="link" onClick={onForgot}>Forgot PIN? Sign out</button>
      </div>
    </main>
  );
}
