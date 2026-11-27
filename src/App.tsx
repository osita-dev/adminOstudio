import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { AuthGuard, RequireSignedOut } from "@/components/layout/AuthGuard";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Analytics from "./pages/Analytics";
import Portfolio from "./pages/Portfolio";
import Services from "./pages/Services";
import Journal from "./pages/Journal";
import Faq from "./pages/Faq";
import Media from "./pages/Media";
import Filters from "./pages/Filters";
import Settings from "./pages/Settings";
import Applications from "./pages/Applications";
import Inquiries from "./pages/Inquiries";
import Bookings from "./pages/Bookings";
import Feedback from "./pages/Feedback";

// ============================================================
// ROUTES (stage 12)
//   /login          → sign in / sign up screen (redirects away if authed)
//   /               → Dashboard        ┐
//   /analytics      → Analytics (GA4)  │
//   /portfolio      → Portfolio (CMS)  ├ behind AuthGuard
//   /services       → Services (CMS)   │
//   /journal        → Journal (CMS)    │
//   /faq            → FAQ (CMS)        │
//   /media          → Media (browser)  │
//   /filters        → Filters (CMS)    │
//   /settings       → Settings (CMS)   │  (stage 07: no data
//   /applications   → Applications     │   without a session)
//   /inquiries      → Inquiries        │
//   /bookings       → Bookings         │
//   /feedback       → Launch Feedback  ┘
//   *               → redirect to /
// ============================================================

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <Sonner richColors position="top-right" />
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <RequireSignedOut>
              <Login />
            </RequireSignedOut>
          }
        />
        <Route element={<AuthGuard />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/portfolio" element={<Portfolio />} />
          <Route path="/services" element={<Services />} />
          <Route path="/journal" element={<Journal />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/media" element={<Media />} />
          <Route path="/filters" element={<Filters />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/applications" element={<Applications />} />
          <Route path="/inquiries" element={<Inquiries />} />
          <Route path="/bookings" element={<Bookings />} />
          <Route path="/feedback" element={<Feedback />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </QueryClientProvider>
);

export default App;
