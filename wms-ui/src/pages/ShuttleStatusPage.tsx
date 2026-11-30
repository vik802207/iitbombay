import { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Grid,
  LinearProgress,
  Stack,
  Typography,
} from "@mui/material";
import { BatteryCharging, Bot } from "lucide-react";
import { api } from "../api/client";
import type { ShuttleStatus } from "../types";

export function ShuttleStatusPage() {
  const [shuttle, setShuttle] = useState<ShuttleStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await api.getShuttleStatus();
        if (active) {
          setShuttle(res);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load shuttle status."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !shuttle) {
    return <Alert severity="error">{error ?? "Shuttle record unavailable."}</Alert>;
  }

  const batteryColor =
    shuttle.battery_percent >= 50
      ? "success"
      : shuttle.battery_percent >= 25
        ? "warning"
        : "error";

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h5">Shuttle Status</Typography>
        <Typography variant="body2" color="text.secondary">
          Database-backed telemetry for the floor transfer shuttle.
        </Typography>
      </Box>

      <Grid container spacing={2.5}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent sx={{ p: 3 }}>
              <Stack spacing={2.5}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Bot size={34} color="#0f2942" />
                    <Box>
                      <Typography variant="overline" color="text.secondary">
                        Shuttle Identifier
                      </Typography>
                      <Typography variant="h4" fontWeight={800}>
                        {shuttle.identifier}
                      </Typography>
                    </Box>
                  </Stack>
                  <Chip
                    label={shuttle.status}
                    color={
                      shuttle.status === "ONLINE" || shuttle.status === "IDLE"
                        ? "success"
                        : shuttle.status === "BUSY"
                          ? "warning"
                          : "error"
                    }
                    sx={{ fontWeight: 700 }}
                  />
                </Stack>

                <Box>
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    sx={{ mb: 1 }}
                  >
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <BatteryCharging size={18} />
                      <Typography variant="subtitle2">Battery Level</Typography>
                    </Stack>
                    <Typography variant="h6" fontWeight={700}>
                      {shuttle.battery_percent}%
                    </Typography>
                  </Stack>
                  <LinearProgress
                    variant="determinate"
                    value={shuttle.battery_percent}
                    color={batteryColor}
                    sx={{ height: 12, borderRadius: 6 }}
                  />
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card sx={{ height: "100%" }}>
            <CardContent sx={{ p: 3 }}>
              <Stack spacing={2}>
                <Typography variant="h6">Operational Telemetry</Typography>
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">
                    Last known floor position
                  </Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {shuttle.last_location_code}
                  </Typography>
                </Stack>
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">
                    Recorded transfer movements
                  </Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {shuttle.total_movements}
                  </Typography>
                </Stack>
                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2" color="text.secondary">
                    Last database update
                  </Typography>
                  <Typography variant="body2" fontWeight={600}>
                    {new Date(shuttle.updated_at).toLocaleString()}
                  </Typography>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Stack>
  );
}
