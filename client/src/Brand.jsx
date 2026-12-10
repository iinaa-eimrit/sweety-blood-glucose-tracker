import { Droplet } from 'lucide-react';

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon"><Droplet size={22} fill="currentColor" strokeWidth={1.5} /></span>
      <span><strong>Sweety</strong><small>Glucose tracker</small></span>
    </div>
  );
}
