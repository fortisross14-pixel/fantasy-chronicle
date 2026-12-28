import { createRoot } from 'react-dom/client';
const root = document.getElementById('root')!;
if (import.meta.env.DEV && location.search.includes('lab')) void import('./lab').then((m) => m.lab(root));
else createRoot(root).render(<div />);
