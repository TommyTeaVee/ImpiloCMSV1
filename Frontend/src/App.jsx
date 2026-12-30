import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, useLocation } from "react-router-dom";

import Home from "./pages/Home";
import MagazineReader from "./components/magazine/MagazineReader.jsx";
import ArticlePage from "./pages/ArticlePage.jsx";
import GamesHub from "./pages/GamesHub.jsx";
import GameGuidePage from "./pages/GameGuidePage.jsx";
import NotFound from "./pages/NotFound.jsx";
import { initMatomo, trackPageView } from "./services/Matomo";
 import { ensureReader } from "./services/readerIdentity";
// Private pages: client-only, not prerendered
const ReaderDashboard = lazy(() => import("./pages/ReaderDashboard.jsx"));
const EditorialCMS = lazy(() => import("./pages/EditorialCMS.jsx"));
const EditorialWorkspace = lazy(() => import("./components/editorial/EditorialWorkspace.jsx"));
const EditorialLogin = lazy(() => import("./pages/EditorialLogin.jsx"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard.jsx"));
const ModelPreview = lazy(() => import("./pages/ModelPreview.jsx"));
const MediaPickerTest = lazy(() => import("./pages/MediaPickerTest.jsx"));
const CloudFrontMediaTest = lazy(() => import("./pages/CloudFrontMediaTest.jsx"));
 import AboutPage from "./pages/AboutPage.jsx";
import ReadersDigest from "./pages/ReadersDigest.jsx";
import CompetitionRules from "./pages/CompetitionRules.jsx";
import ModelsIndex from "./pages/ModelsIndex.jsx";
import ModelPage from "./pages/ModelPage.jsx";
    import ContactsPage from "./pages/ContactsPage.jsx";
    import PrivacyPage from "./pages/PrivacyPage.jsx";
import SiteFooter from "./pages/SiteFooter.jsx";
// Counts one page view per route change (private pages are skipped inside trackPageView)
function RouteTracker() {
  const location = useLocation();
  useEffect(() => {
    trackPageView(document.title);
  }, [location.pathname]);
  return null;
}

function App() {
  useEffect(() => {
       initMatomo(localStorage.getItem("userId"));
       ensureReader().then((u) => { if (u) window._paq?.push(["setUserId", u.id]); });
     }, []);
  

  return (
    <Suspense fallback={null}>
      <RouteTracker />
      <Routes>
        {/* Public */}
        <Route path="/" element={<Home />} />
         <Route path="/about" element={<AboutPage />} />
        <Route path="/readers-digest" element={<ReadersDigest />} />
        <Route path="/competition-rules" element={<CompetitionRules />} />
        <Route path="/models" element={<ModelsIndex />} />
        <Route path="/models/:slug" element={<ModelPage />} />
        <Route path="/contact" element={<ContactsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/articles/:slug" element={<ArticlePage />} />
        <Route path="/games" element={<GamesHub />} />
        <Route path="/games/:slug" element={<GameGuidePage />} />

        {/* Magazine reader */}
        <Route path="/read/:slug" element={<MagazineReader />} />
        <Route path="/read/:slug/page/:pageNumber" element={<MagazineReader />} />

        {/* Issue preview (admin/editor only, not indexed) */}
        <Route path="/preview/:slug" element={<MagazineReader />} />
        <Route path="/preview/:slug/page/:pageNumber" element={<MagazineReader />} />

        {/* Reader dashboard */}
        <Route path="/reader" element={<ReaderDashboard />} />

        {/* Editorial CMS */}
        <Route path="/editorial/login" element={<EditorialLogin />} />
        <Route path="/editorial" element={<EditorialCMS />} />
        <Route path="/editorial/new" element={<EditorialWorkspace />} />
        <Route path="/editorial/model-preview/:articleId" element={<ModelPreview />} />

        {/* Administration */}
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/:section" element={<AdminDashboard />} />

        {/* Development and testing */}
        <Route path="/media-picker-test" element={<MediaPickerTest />} />
        <Route path="/cloudfront-test" element={<CloudFrontMediaTest />} />

        {/* Fallback: a real not-found page, not a redirect */}
        <Route path="*" element={<NotFound />} />
      </Routes>

      {/* About, Contact, Privacy, Sitemap and the newsletter on every public page (hidden on private tools) */}
      <SiteFooter />
    </Suspense>
  );
}

export default App;