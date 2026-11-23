import { useEffect, useRef } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { LogoMark } from './Icons.jsx';
import { useModel } from '../context/ModelContext.jsx';

const links = [
  { to: '/', label: 'Subjek', end: true },
  { to: '/kenali', label: 'Kenali Wajah' },
  { to: '/tambah', label: 'Tambah Dataset' },
  { to: '/eigenfaces', label: 'Eigenfaces' },
  { to: '/pengaturan', label: 'Pengaturan' },
];

const dotColor = {
  ready: 'bg-brand',
  busy: 'bg-amber-500 animate-pulse',
  error: 'bg-danger',
};

function ModelBadge() {
  const { status, updating, error } = useModel();
  let state = 'ready';
  let label = 'Model siap';
  if (error) {
    state = 'error';
    label = 'Model belum siap';
  } else if (updating) {
    state = 'busy';
    label = 'Memperbarui model…';
  } else if (!status) {
    state = 'busy';
    label = 'Memuat model…';
  }
  return (
    <div className="ml-auto flex items-center gap-2 text-[13.5px] whitespace-nowrap" role="status" aria-live="polite">
      <span className={`size-[9px] shrink-0 ${dotColor[state]}`} aria-hidden="true" />
      <strong>{label}</strong>
      {status && !updating && !error && (
        <span className="hidden text-ink-2 sm:inline">
          — v{status.version}, <i>k</i> = {status.k}, {status.imageCount} citra
        </span>
      )}
    </div>
  );
}

const linkClass = ({ isActive }) =>
  `-mb-px flex items-center border-b-2 text-[15.5px] whitespace-nowrap no-underline transition-colors hover:text-brand ${
    isActive ? 'border-brand font-medium text-brand' : 'border-transparent text-ink'
  }`;

export default function Navbar() {
  const { pathname } = useLocation();
  const navRef = useRef(null);

  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector('[aria-current="page"]');
    if (!active || nav.scrollWidth <= nav.clientWidth) return;
    const offset = active.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    nav.scrollLeft += offset - (nav.clientWidth - active.offsetWidth) / 2;
  }, [pathname]);

  return (
    <header className="sticky top-0 z-10 border-b border-ink bg-white">
      <div className="page-container flex flex-wrap items-center gap-x-6 pt-3 lg:min-h-[72px] lg:flex-nowrap lg:gap-10 lg:pt-0">
        <Link
          to="/"
          aria-label="EigenTsar, beranda"
          className="flex shrink-0 items-center gap-2.5 font-serif text-[22px] font-semibold tracking-[-0.01em] text-ink no-underline sm:text-[25px]"
        >
          <LogoMark />
          <span>EigenTsar</span>
        </Link>
        <nav
          ref={navRef}
          aria-label="Navigasi utama"
          className="no-scrollbar order-3 flex h-12 w-full gap-[26px] overflow-x-auto pr-10 [mask-image:linear-gradient(to_right,#000_calc(100%_-_40px),transparent)] lg:order-none lg:h-auto lg:w-auto lg:self-stretch lg:pr-0 lg:[mask-image:none]"
        >
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <ModelBadge />
      </div>
    </header>
  );
}
