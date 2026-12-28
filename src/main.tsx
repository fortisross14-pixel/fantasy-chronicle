import '@fontsource/grenze-gotisch/latin-500.css';
import '@fontsource/grenze-gotisch/latin-700.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/latin-800.css';
import './ui/style.css';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';

const root = document.getElementById('root')!;
if (import.meta.env.DEV && location.search.includes('lab=')) void import('./lab').then((m) => m.lab(root));
else createRoot(root).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator) addEventListener('load', () => setTimeout(() => { void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); }, 15000)); // the first castle loads before the copy for offline play
