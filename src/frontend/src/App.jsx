import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import Subjects from './pages/Subjects.jsx';
import SubjectDetail from './pages/SubjectDetail.jsx';
import Recognize from './pages/Recognize.jsx';
import AddDataset from './pages/AddDataset.jsx';
import Eigenfaces from './pages/Eigenfaces.jsx';
import Settings from './pages/Settings.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1 pt-9 pb-16 sm:pt-[52px] sm:pb-24">
        <div className="page-container">
          <Routes>
            <Route path="/" element={<Subjects />} />
            <Route path="/subjek/:id" element={<SubjectDetail />} />
            <Route path="/kenali" element={<Recognize />} />
            <Route path="/tambah" element={<AddDataset />} />
            <Route path="/eigenfaces" element={<Eigenfaces />} />
            <Route path="/pengaturan" element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </main>
      <Footer />
    </div>
  );
}
