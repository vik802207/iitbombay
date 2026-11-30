import React, { useState } from "react";
import {
  AppBar,
  Box,
  Button,
  Chip,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  BarChart3,
  Bot,
  LayoutGrid,
  LogOut,
  Menu,
  UserCog,
  Warehouse,
} from "lucide-react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import type { Role } from "../types";

interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
  roles: Role[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Warehouse Map",
    path: "/",
    icon: <LayoutGrid size={18} />,
    roles: ["ADMIN", "AUDITOR", "TECHNICIAN"],
  },
  {
    label: "Shuttle Status",
    path: "/shuttle",
    icon: <Bot size={18} />,
    roles: ["ADMIN", "AUDITOR", "TECHNICIAN"],
  },
  {
    label: "Auditor Dashboard",
    path: "/auditor",
    icon: <BarChart3 size={18} />,
    roles: ["ADMIN", "AUDITOR"],
  },
  {
    label: "User Admin",
    path: "/admin/users",
    icon: <UserCog size={18} />,
    roles: ["ADMIN"],
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (!user) return <>{children}</>;

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column", bgcolor: "background.default" }}>
      <AppBar position="sticky" elevation={0} sx={{ borderBottom: "1px solid rgba(255,255,255,0.12)" }}>
        <Toolbar sx={{ gap: 1.5 }}>
          {isMobile && (
            <IconButton
              color="inherit"
              edge="start"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={22} />
            </IconButton>
          )}
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mr: 2 }}>
            <Warehouse size={22} />
            <Typography variant="h6" component="div" noWrap>
              ShuttleWMS
            </Typography>
          </Box>

          {!isMobile && (
            <Box component="nav" aria-label="Main navigation" sx={{ display: "flex", gap: 0.75, flexGrow: 1 }}>
              {visibleNav.map((item) => {
                const active = location.pathname === item.path;
                return (
                  <Button
                    key={item.path}
                    component={RouterLink}
                    to={item.path}
                    startIcon={item.icon}
                    color="inherit"
                    sx={{
                      px: 1.5,
                      bgcolor: active ? "rgba(255,255,255,0.16)" : "transparent",
                      "&:hover": { bgcolor: "rgba(255,255,255,0.1)" },
                    }}
                  >
                    {item.label}
                  </Button>
                );
              })}
            </Box>
          )}

          {isMobile && <Box sx={{ flexGrow: 1 }} />}

          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Chip
              label={`${user.username} (${user.role})`}
              size="small"
              sx={{
                color: "white",
                bgcolor: "rgba(255,255,255,0.16)",
                fontWeight: 600,
              }}
            />
            <Button
              color="inherit"
              size="small"
              startIcon={<LogOut size={16} />}
              onClick={handleLogout}
            >
              Sign out
            </Button>
          </Box>
        </Toolbar>
      </AppBar>

      <Drawer
        anchor="left"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      >
        <Box sx={{ width: 250, pt: 1 }} role="presentation">
          <Box sx={{ px: 2, py: 1.5, borderBottom: "1px solid #e2e8f0" }}>
            <Typography variant="subtitle1" fontWeight={700}>
              ShuttleWMS
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Signed in as {user.username} ({user.role})
            </Typography>
          </Box>
          <List>
            {visibleNav.map((item) => (
              <ListItemButton
                key={item.path}
                component={RouterLink}
                to={item.path}
                selected={location.pathname === item.path}
                onClick={() => setDrawerOpen(false)}
              >
                <ListItemIcon>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} />
              </ListItemButton>
            ))}
          </List>
        </Box>
      </Drawer>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          width: "100%",
          maxWidth: 1280,
          mx: "auto",
          px: { xs: 1.5, sm: 3 },
          py: { xs: 2, sm: 3 },
        }}
      >
        {children}
      </Box>
    </Box>
  );
}
