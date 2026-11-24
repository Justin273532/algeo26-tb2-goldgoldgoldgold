import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { CloseIcon, LogoMark, MenuIcon, MoonIcon, SunIcon } from './Icons.jsx';
import { useModel } from '../context/ModelContext.jsx';

const links = [
  { to: '/', label: 'Subjek', end: true },
  { to: '/eigenfaces', label: 'Eigenfaces' },
  { to: '/pengaturan', label: 'Pengaturan' },
];

const actions = [
  { to: '/kenali', label: 'Kenali wajah', outline: false },
  { to: '/tambah', label: 'Tambah dataset', outline: true },
];

const textLink = ({ isActive }) =>
  `text-[14.5px] whitespace-nowrap no-underline transition-colors hover:text-brand ${
    isActive ? 'font-medium text-brand' : 'text-ink'
  }`;

const actionLink =
  (outline, full = false) =>
  ({ isActive }) =>
    `btn h-10 px-4 text-[14.5px] whitespace-nowrap ${outline ? 'btn-outline' : ''} ${full ? 'w-full' : ''} ${
      isActive ? 'ring-2 ring-brand/40 ring-offset-2 ring-offset-page' : ''
    }`;

function Reveal({ open, children }) {
  return (
    <span
      aria-hidden="true"
      className={`grid transition-[grid-template-columns,opacity] duration-300 ease-out ${
        open ? 'grid-cols-[1fr] opacity-100' : 'grid-cols-[0fr] opacity-0'
      }`}
    >
      <span className="min-w-0 overflow-hidden">
        <span className="block pl-2 whitespace-nowrap">{children}</span>
      </span>
    </span>
  );
}

const UPDATING = 'Memperbarui model…';

function ModelIsland({ updating }) {
  return (
    <>
      <span role="status" className="sr-only">
        {updating ? UPDATING : ''}
      </span>
      <Reveal open={updating}>
        <span className="flex h-8 items-center gap-2 rounded-full bg-ink px-3 text-[13px] font-semibold text-page">
          <span className="spinner size-3.5" aria-hidden="true" />
          {UPDATING}
        </span>
      </Reveal>
    </>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');

  const toggle = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {}
    setDark(!dark);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
      title={dark ? 'Mode terang' : 'Mode gelap'}
      className="grid size-11 cursor-pointer place-items-center rounded-[2px] text-ink transition-colors hover:bg-soft max-lg:ml-auto lg:size-10"
    >
      {dark ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

export default function Navbar() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const { updating } = useModel();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="pointer-events-none sticky top-0 z-10 h-[78px] pt-3">
      <div className="page-container">
        <div
          className={`pointer-events-auto rounded-md border border-line-soft shadow-[0_8px_24px_-14px_rgb(20_33_61/0.35)] dark:shadow-[0_8px_24px_-14px_rgb(0_0_0/0.6)] backdrop-blur-md backdrop-saturate-150 transition-colors ${
            open ? 'bg-page/95' : 'bg-page/85'
          }`}
        >
          <div className="flex h-16 items-center gap-3 pr-2 pl-3 sm:gap-4 sm:pl-4 lg:pr-3">
            <Link
              to="/"
              aria-label="EigenTsar, beranda"
              className="flex shrink-0 items-center gap-2.5 text-[21px] font-semibold tracking-[-0.01em] text-ink no-underline"
            >
              <LogoMark />
              <span
                className={`grid grid-cols-[1fr] opacity-100 transition-[grid-template-columns,opacity] duration-300 ease-out ${
                  updating ? 'max-sm:grid-cols-[0fr] max-sm:opacity-0' : ''
                }`}
              >
                <span className="min-w-0 overflow-hidden whitespace-nowrap">EigenTsar</span>
              </span>
            </Link>
            <ModelIsland updating={updating} />

            <nav aria-label="Navigasi utama" className="ml-auto hidden items-center gap-7 lg:flex">
              {links.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className={textLink}>
                  {l.label}
                </NavLink>
              ))}
              <span className="h-7 w-px bg-line-soft" aria-hidden="true" />
              <div className="flex items-center gap-2.5">
                {actions.map((a) => (
                  <NavLink key={a.to} to={a.to} className={actionLink(a.outline)}>
                    {a.label}
                  </NavLink>
                ))}
              </div>
            </nav>

            <ThemeToggle />

            <button
              type="button"
              aria-expanded={open}
              aria-controls="menu-utama"
              aria-label={open ? 'Tutup menu' : 'Buka menu'}
              onClick={() => setOpen((v) => !v)}
              className="grid size-11 cursor-pointer place-items-center rounded-[2px] text-ink transition-colors hover:bg-soft lg:hidden"
            >
              {open ? <CloseIcon size={20} /> : <MenuIcon />}
            </button>
          </div>

          <div
            id="menu-utama"
            className={`grid transition-[grid-template-rows] duration-300 ease-out lg:hidden ${
              open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
            }`}
            inert={open ? undefined : ''}
          >
            <nav aria-label="Navigasi utama" className="min-h-0 overflow-hidden">
              <div className="border-t border-line-soft px-3 pt-2 pb-3 sm:px-4">
                {links.map((l) => (
                  <NavLink
                    key={l.to}
                    to={l.to}
                    end={l.end}
                    className={({ isActive }) =>
                      `flex h-12 items-center border-b border-line-soft text-[16px] no-underline transition-colors hover:text-brand ${
                        isActive ? 'font-medium text-brand' : 'text-ink'
                      }`
                    }
                  >
                    {l.label}
                  </NavLink>
                ))}
                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {actions.map((a) => (
                    <NavLink key={a.to} to={a.to} className={actionLink(a.outline, true)}>
                      {a.label}
                    </NavLink>
                  ))}
                </div>
              </div>
            </nav>
          </div>
        </div>
      </div>
    </header>
  );
}
