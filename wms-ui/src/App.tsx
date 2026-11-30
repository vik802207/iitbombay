import React from "react";
import { Alert, Box, CircularProgress } from "@mui/material";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { Layout } from "./components/Layout";
import { AdminUsersPage } from "./pages/AdminUsersPage";
import { AuditorDashboardPage } from "./pages/AuditorDashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { ShuttleStatusPage } from "./pages/ShuttleStatusPage";
import { WarehouseMapPage } from "./pages/WarehouseMapPage";
import type { Role } from "./types";

function RequireAuth({
  roles,
  children,
}: {
  roles?: Role[];
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 10 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <Layout>
        <Alert severity="error">
          Access denied. Your role ({user.role}) does not have permission to view this page.
        </Alert>
      </Layout>
    );
  }

  return <Layout>{children}</Layout>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <RequireAuth>
                <WarehouseMapPage />
              </RequireAuth>
            }
          />
          <Route
            path="/shuttle"
            element={
              <RequireAuth>
                <ShuttleStatusPage />
              </RequireAuth>
            }
          />
          <Route
            path="/auditor"
            element={
              <RequireAuth roles={["AUDITOR", "ADMIN"]}>
                <AuditorDashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/admin/users"
            element={
              <RequireAuth roles={["ADMIN"]}>
                <AdminUsersPage />
              </RequireAuth>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
