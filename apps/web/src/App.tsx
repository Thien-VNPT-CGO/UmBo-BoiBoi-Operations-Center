import { lazy, Suspense, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider, useApp } from "./store/AppStore";
import { AuthProvider } from "./store/AuthStore";
import { Shell } from "./components/layout";
import { ToastHost } from "./components/ui";
import { DataGate } from "./components/DataGate";
import AccessDenied from "./components/AccessDenied";
import { AuthGate } from "./components/AuthGate";

import Launcher from "./pages/Launcher";
import Dashboard from "./pages/Dashboard";
import Orders from "./pages/Orders";
import Shipping from "./pages/Shipping";
import Approvals from "./pages/Approvals";
import Maintenance from "./pages/Maintenance";
import Products from "./pages/Products";
import StockTransfer from "./pages/StockTransfer";
import Finance from "./pages/Finance";
import Integrations from "./pages/Integrations";
import ProjectCharter from "./pages/ProjectCharter";
import PendingModule from "./pages/PendingModule";
import IAM from "./pages/IAM";
import NotFound from "./pages/NotFound";

/**
 * Các phân hệ chưa có bộ nối dữ liệu thật.
 *
 * Trang nghiệp vụ của nhóm này được giữ ở `legacy/pages` (ngoài bundle) để dùng
 * lại khi có nguồn thật. Hiện tại chúng chỉ hiển thị trạng thái khóa và tự mở
 * khi dữ liệu thật xuất hiện.
 */
const pending: { path: string; code: string }[] = [
  { path: "/night-sales", code: "M03" },
  { path: "/sales-monitor", code: "M04" },
  { path: "/inventory", code: "M08" },
  { path: "/ai", code: "M12" },
  { path: "/workflows", code: "M25" },
  { path: "/notifications", code: "M07" },
  { path: "/data", code: "M15" },
  { path: "/copilot", code: "M27" },
  { path: "/website", code: "M05" },
  { path: "/production", code: "M16" },
  { path: "/quality", code: "M17" },
  { path: "/cold-chain", code: "M18" },
  { path: "/crm", code: "M19" },
  { path: "/branches", code: "M20" },
  { path: "/procurement", code: "M21" },
  { path: "/hr", code: "M22" },
  { path: "/marketing", code: "M23" },
  { path: "/knowledge", code: "M24" },
  { path: "/incidents", code: "M26" },
];

function Guard({ code, children }: { code: string; children: ReactNode }) {
  const { canAccess } = useApp();
  if (!canAccess(code)) return <AccessDenied code={code} />;
  return <DataGate code={code}>{children}</DataGate>;
}

/**
 * M31 kéo theo thư viện QR (qrcode + jsQR) nên tách khỏi bundle khởi động;
 * chỉ tải khi người dùng mở /zalo-transfer.
 */
const ZaloTransfer = lazy(() => import("./pages/ZaloTransfer"));
/** M32 giữ toàn bộ khung chat và trình quản lý kênh, tách khỏi bundle khởi động. */
const ZaloHub = lazy(() => import("./pages/ZaloHub"));

function PageLoading() {
  return (
    <div className="grid min-h-[40vh] place-items-center text-[0.78rem] text-muted">Đang tải phân hệ…</div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AuthProvider>
          <AuthGate>
            <Shell>
              <Routes>
                <Route path="/" element={<Launcher />} />
                <Route path="/dashboard" element={<Guard code="M01"><Dashboard /></Guard>} />
                <Route path="/orders" element={<Guard code="M02"><Orders /></Guard>} />
                <Route path="/shipping" element={<Guard code="M06"><Shipping /></Guard>} />
                <Route path="/approvals" element={<Guard code="M13"><Approvals /></Guard>} />
                <Route path="/maintenance" element={<Guard code="M14"><Maintenance /></Guard>} />
                <Route path="/products" element={<Guard code="M28"><Products /></Guard>} />
                <Route path="/stock-transfer" element={<Guard code="M30"><StockTransfer /></Guard>} />
                <Route path="/zalo-transfer" element={<Guard code="M31"><Suspense fallback={<PageLoading />}><ZaloTransfer /></Suspense></Guard>} />
                <Route path="/zalo-hub" element={<Guard code="M32"><Suspense fallback={<PageLoading />}><ZaloHub /></Suspense></Guard>} />
                <Route path="/finance" element={<Guard code="M09"><Finance /></Guard>} />
                <Route path="/integrations" element={<Guard code="M11"><Integrations /></Guard>} />
                <Route path="/de-an" element={<Guard code="M29"><ProjectCharter /></Guard>} />
                <Route path="/iam" element={<Guard code="M10"><IAM /></Guard>} />
                {pending.map((g) => (
                  <Route key={g.path} path={g.path} element={<Guard code={g.code}><PendingModule code={g.code} /></Guard>} />
                ))}
                <Route path="/home" element={<Navigate to="/" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Shell>
          </AuthGate>
          <ToastHost />
        </AuthProvider>
      </BrowserRouter>
    </AppProvider>
  );
}
