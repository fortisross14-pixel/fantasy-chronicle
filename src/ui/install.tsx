import { MonitorDown } from 'lucide-react';
import { useEffect, useState } from 'react';

/** The browser's own question "install this app?". Chrome and Edge hand it over once, soon after the page opens, so this file listens from the start. */
type Ask = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
let ask: Ask | null = null, done = false; const heard = new Set<() => void>(), tell = () => heard.forEach((f) => f());
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e as Ask; done = false; tell(); });
addEventListener('appinstalled', () => { ask = null; done = true; tell(); });
/** Opened from its own icon, not in a browser tab. */
const own = ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches) || (navigator as { standalone?: boolean }).standalone === true;

/** The copy for offline play. */
export const keepCopy = () => { if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); };

/** Where the browser hides it, for those that do not let a page ask. */
function byHand(): string {
  const ua = navigator.userAgent, pad = /iPad|iPhone/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (pad) return 'Press Share, then Add to Home Screen. Castles stay in the browser: save them to a file in Options first.';
  if (/Firefox/.test(ua)) return 'Firefox does not let the game ask. Open this page in Chrome or Edge and press Install there.';
  if (/Macintosh/.test(ua) && !/Chrome|Edg/.test(ua)) return 'In the File menu, choose Add to Dock. Castles stay in the browser: save them to a file in Options first.';
  return 'Look for the install sign at the right end of the address bar, or Install in the browser menu. If it is already installed, open it from its icon.';
}

/** Shared by the home page and Options. `can` is false when the game already runs from its own icon. */
export function useInstall() {
  const [, tick] = useState(0), [text, setText] = useState('');
  useEffect(() => { const f = () => tick((v) => v + 1); heard.add(f); return () => { heard.delete(f); }; }, []);
  const press = async () => {
    if (done) return; keepCopy(); if (!ask) { setText(byHand()); return; }
    const a = ask; ask = null; setText(''); try { await a.prompt(); if ((await a.userChoice).outcome === 'accepted') { done = true; tell(); } } catch { setText(byHand()); }
  };
  return { can: !own, press, label: done ? 'Installed' : 'Install', done, text: done ? 'Installed. Open it from its own icon.' : text, Icon: MonitorDown };
}
