import { NavLink, Link } from 'react-router-dom';
import { LogoMark } from './Icons.jsx';

const links = [
  { to: '/', label: 'Subjek', end: true },
  { to: '/kenali', label: 'Kenali Wajah' },
  { to: '/tambah', label: 'Tambah Dataset' },
  { to: '/eigenfaces', label: 'Eigenfaces' },
  { to: '/pengaturan', label: 'Pengaturan' },
];

const linkClass = ({ isActive }) =>
  `-mb-px flex items-center border-b-2 text-[15.5px] whitespace-nowrap no-underline transition-colors hover:text-brand ${
    isActive ? 'border-brand font-medium text-brand' : 'border-transparent text-ink'
  }`;

export default function Navbar() {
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
          aria-label="Navigasi utama"
          className="no-scrollbar order-3 flex h-12 w-full gap-[26px] overflow-x-auto lg:order-none lg:h-auto lg:w-auto lg:self-stretch"
        >
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}