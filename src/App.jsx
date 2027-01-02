import React, { Suspense, lazy, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import AnalyticsPixels from "./components/AnalyticsPixels";
import MobileBottomNav from "./components/MobileBottomNav";
import { ChromeStyles, SiteFooter } from "./components/SiteChrome";
import AdminMobileNav from "./components/AdminMobileNav";
import ExitIntentPopup from "./components/ExitIntentPopup";
import { useSettings } from "./hooks/useSettings";
import { MotionConfig, motion } from "motion/react";

// Eager: pages that load on first paint (homepage + most-visited storefront pages)
import HomePage from "./pages/HomePage";

// Lazy: split bundles per route. Admin and seldom-visited pages are deferred so
// first-time visitors don't download the admin dashboard / PDF lib / etc. just to
// browse products. Each route loads its own chunk on demand.
const CategoryPage      = lazy(() => import("./pages/CategoryPage"));
const ProductDetails    = lazy(() => import("./pages/ProductDetails"));
const CartPage          = lazy(() => import("./pages/CartPage"));
const SearchPage        = lazy(() => import("./pages/SearchPage"));
const AuthPage          = lazy(() => import("./pages/AuthPage"));
const MyOrders          = lazy(() => import("./pages/MyOrders"));
const SharedCartPage     = lazy(() => import("./pages/SharedCartPage"));
const ProfilePage       = lazy(() => import("./pages/ProfilePage"));
const WishlistPage      = lazy(() => import("./pages/WishlistPage"));
const BundlePage        = lazy(() => import("./pages/BundlePage"));
const NotFound          = lazy(() => import("./pages/NotFound"));
const PaymentResult     = lazy(() => import("./pages/PaymentResult"));
const StorePage         = lazy(() => import("./pages/StorePage"));
const ContactPage       = lazy(() => import("./pages/ContactPage"));
const TrackOrder        = lazy(() => import("./pages/TrackOrder"));

// Admin-only — never loaded for storefront visitors. Admin signs in through
// the same /user-login page; the server returns a JWT with role:"admin" and
// the client routes them to /admin-dashboard from there.
const AdminDashboard    = lazy(() => import("./pages/AdminDashboard"));
const AddProduct        = lazy(() => import("./pages/AddProduct"));
const UsersList         = lazy(() => import("./pages/UsersList"));
const CustomerRecord     = lazy(() => import("./pages/CustomerRecord"));
const ManageCategories  = lazy(() => import("./pages/ManageCategories"));
const AdminOrders       = lazy(() => import("./pages/AdminOrders"));
const CouponsPage       = lazy(() => import("./pages/CouponsPage"));
const BulkImport        = lazy(() => import("./pages/BulkImport"));
const AdminCycles       = lazy(() => import("./pages/AdminCycles"));

// Safe localStorage read. If the JSON is corrupted we DROP the bad value (so
// the next render shows the logged-out state) instead of returning null and
// hanging on the loading screen.
const safeGetUser = () => {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    // Treat anything that isn't a real object as corrupt
    if (!parsed || typeof parsed !== "object") {
      try { localStorage.removeItem("user"); } catch {}
      return null;
    }
    return parsed;
  } catch {
    try { localStorage.removeItem("user"); } catch {}
    return null;
  }
};

// Send a signed-out visitor to the login page and bring them back afterwards.
function ToLogin() {
  const loc = useLocation();
  return <Navigate to="/user-login" replace state={{ from: loc.pathname + loc.search }} />;
}

const RouteFallback = () => (
  <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-3)" }}>
    <span style={{ display: "inline-block", width: 22, height: 22, border: "1.5px solid var(--line)", borderTopColor: "var(--text)", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
  </div>
);

function App() {
  const { pathname } = useLocation(); // also forces re-render on route change
  // Every page change starts at the top. Hash links keep their own scroll.
  useEffect(() => {
    if (window.location.hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);
  // fmtPrice() reads the VAT settings from a cache that useSettings writes after
  // the fetch. Subscribing here re-renders the tree once settings arrive, so
  // product prices use the fresh VAT instead of last visit's.
  useSettings();
  const ADMIN = ["/admin", "/add-product", "/customers", "/manage-categories", "/coupons", "/bulk-import", "/cycles"];
  const showFooter = !["/", "/home", "/user-login", "/register"].includes(pathname) && !pathname.startsWith("/payment") && !ADMIN.some((p) => pathname.startsWith(p));
  // Storefront pages get the glass backdrop; admin pages keep their flat look.
  const isAdminPath = pathname.startsWith("/admin") || ADMIN.some((p) => pathname.startsWith(p));
  useEffect(() => { document.body.classList.toggle("sf-ambient", !isAdminPath); }, [isAdminPath]);

  const user = safeGetUser();
  // Admin gate: flag + token must both exist. Server still re-validates via JWT.
  const isAdmin =
    localStorage.getItem("isAdmin") === "true" &&
    !!localStorage.getItem("token");

  if (user === null && localStorage.getItem("user")) {
    return <div style={{ textAlign: "center", padding: "50px" }}>⏳ جاري تحميل الحساب...</div>;
  }

  return (
    // reducedMotion="user": every motion.* animation in the app turns off for people who asked for less motion.
    <MotionConfig reducedMotion="user">
      <AnalyticsPixels />
      <Suspense fallback={<RouteFallback />}>
        {/* Soft fade between pages. Keyed by the first path segment, so moving between
            products (/product/1 → /product/2) does not remount the page. Opacity only:
            a transform here would trap fixed-position popups inside the page. */}
        <motion.div key={pathname.split("/")[1] || "home"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
        <Routes>
          <Route path="/" element={<Navigate to="/home" replace />} />
          <Route path="/user-login" element={isAdmin ? <Navigate to="/admin-dashboard" replace /> : (user && localStorage.getItem("token")) ? <Navigate to="/profile" replace /> : <AuthPage mode="login" />} />
          {/* Legacy /admin-login → unified login. Old bookmarks keep working. */}
          <Route path="/admin-login" element={<Navigate to="/user-login" replace />} />
          <Route path="/register" element={isAdmin ? <Navigate to="/admin-dashboard" replace /> : (user && localStorage.getItem("token")) ? <Navigate to="/profile" replace /> : <AuthPage mode="register" />} />

          <Route path="/home" element={<HomePage />} />
          <Route path="/category/:categoryId" element={<CategoryPage />} />
          <Route path="/product/:id" element={<ProductDetails />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/shared/:token" element={<SharedCartPage />} />
          <Route path="/payment/success" element={<PaymentResult outcome="success" />} />
          <Route path="/payment/cancel"  element={<PaymentResult outcome="cancel" />} />
          <Route path="/payment/failed"  element={<PaymentResult outcome="failed" />} />
          <Route path="/page/:slug" element={<StorePage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/track/:id" element={<TrackOrder />} />

          <Route path="/admin-dashboard"  element={isAdmin ? <AdminDashboard />   : <ToLogin />} />
          <Route path="/add-product"      element={isAdmin ? <AddProduct />       : <ToLogin />} />
          <Route path="/customers"        element={isAdmin ? <UsersList />        : <ToLogin />} />
          <Route path="/customers/:id"    element={isAdmin ? <CustomerRecord />   : <ToLogin />} />
          <Route path="/manage-categories" element={isAdmin ? <ManageCategories /> : <ToLogin />} />
          <Route path="/admin-orders"     element={isAdmin ? <AdminOrders />      : <ToLogin />} />
          <Route path="/coupons"          element={isAdmin ? <CouponsPage />      : <ToLogin />} />
          <Route path="/bulk-import"      element={isAdmin ? <BulkImport />       : <ToLogin />} />
          <Route path="/cycles"           element={isAdmin ? <AdminCycles />      : <ToLogin />} />

          <Route path="/my-orders" element={isAdmin ? <Navigate to="/admin-orders" replace /> : user ? <MyOrders />     : <ToLogin />} />
          <Route path="/profile"   element={isAdmin ? <Navigate to="/admin-dashboard" replace /> : user ? <ProfilePage />  : <ToLogin />} />
          <Route path="/wishlist"  element={<WishlistPage />} />
          <Route path="/search"    element={<SearchPage />} />
          <Route path="/bundle"    element={<BundlePage />} />

          <Route path="*" element={<NotFound />} />
        </Routes>
        </motion.div>
        {showFooter && <SiteFooter />}
      </Suspense>
      <MobileBottomNav />
      <ChromeStyles />
      <AdminMobileNav />
      {/* Storefront marketing only: the admin never sees the discount popup. */}
      {!isAdminPath && <ExitIntentPopup />}
    </MotionConfig>
  );
}

export default App;
