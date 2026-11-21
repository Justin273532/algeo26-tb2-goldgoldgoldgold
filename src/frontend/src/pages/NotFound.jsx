import { Link } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';

export default function NotFound() {
  return (
    <div className="py-10">
      <PageHead title="Halaman tidak ditemukan" lead="Alamat ini tidak ada di EigenTsar." />
      <Link to="/" className="btn btn-lg">
        Kembali ke daftar subjek
      </Link>
    </div>
  );
}
