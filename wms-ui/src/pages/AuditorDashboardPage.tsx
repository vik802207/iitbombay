import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Grid,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { api } from "../api/client";
import { OccupancyChart } from "../components/OccupancyChart";
import type { AuditorDashboardResponse } from "../types";

export function AuditorDashboardPage() {
  const [data, setData] = useState<AuditorDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"pallets" | "movements">("pallets");

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await api.getAuditorDashboard();
        if (active) {
          setData(res);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load auditor dashboard."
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

  const filteredPallets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data?.pallets ?? [];
    if (!q) return list;
    return list.filter(
      (p) =>
        p.pallet_number.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.item_name.toLowerCase().includes(q) ||
        (p.location_code ?? "").toLowerCase().includes(q)
    );
  }, [data, search]);

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !data) {
    return <Alert severity="error">{error ?? "Unable to load dashboard."}</Alert>;
  }

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h5">Auditor Dashboard</Typography>
        <Typography variant="body2" color="text.secondary">
          Read-only occupancy analytics, 7-day trend, stored pallet inventory, and
          shuttle movement ledger.
        </Typography>
      </Box>

      <Grid container spacing={2}>
        <Grid item xs={6} sm={3}>
          <StatCard label="Storage Capacity" value={String(data.summary.total_storage)} />
        </Grid>
        <Grid item xs={6} sm={3}>
          <StatCard
            label="Occupied Slots"
            value={String(data.summary.occupied)}
            color="#b91c1c"
          />
        </Grid>
        <Grid item xs={6} sm={3}>
          <StatCard
            label="Free Slots"
            value={String(data.summary.free)}
            color="#15803d"
          />
        </Grid>
        <Grid item xs={6} sm={3}>
          <StatCard
            label="Occupancy Rate"
            value={`${data.summary.occupancy_rate_percent}%`}
          />
        </Grid>
      </Grid>

      <Card>
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack spacing={2}>
            <Typography variant="h6">
              Occupancy &amp; Free Capacity (Past 7 Days)
            </Typography>
            <OccupancyChart data={data.history_7d} />
            <Alert severity="info" variant="outlined">
              {data.history_definition}
            </Alert>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack spacing={2}>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              justifyContent="space-between"
              alignItems={{ xs: "stretch", sm: "center" }}
              spacing={1.5}
            >
              <Tabs
                value={tab}
                onChange={(_, val) => setTab(val)}
              >
                <Tab
                  label={`Stored Pallets (${data.pallets.length})`}
                  value="pallets"
                />
                <Tab
                  label={`Movement Log (${data.recent_movements.length})`}
                  value="movements"
                />
              </Tabs>

              {tab === "pallets" && (
                <TextField
                  size="small"
                  label="Filter pallets"
                  placeholder="Location, pallet #, barcode, item"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  sx={{ minWidth: { sm: 260 } }}
                />
              )}
            </Stack>

            {tab === "pallets" ? (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Location</TableCell>
                      <TableCell>Pallet #</TableCell>
                      <TableCell>Barcode</TableCell>
                      <TableCell>Item / Product</TableCell>
                      <TableCell align="right">Qty</TableCell>
                      <TableCell>Loaded By</TableCell>
                      <TableCell>Loaded At</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredPallets.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} align="center">
                          No stored pallets match the current filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredPallets.map((pallet) => (
                        <TableRow key={pallet.id}>
                          <TableCell>
                            <Chip
                              label={pallet.location_code ?? "-"}
                              size="small"
                              color="error"
                              variant="outlined"
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>
                            {pallet.pallet_number}
                          </TableCell>
                          <TableCell>{pallet.barcode}</TableCell>
                          <TableCell>{pallet.item_name}</TableCell>
                          <TableCell align="right">{pallet.quantity}</TableCell>
                          <TableCell>{pallet.loaded_by_username ?? "-"}</TableCell>
                          <TableCell>
                            {new Date(pallet.loaded_at).toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Action</TableCell>
                      <TableCell>Route</TableCell>
                      <TableCell>Pallet #</TableCell>
                      <TableCell>Item / Product</TableCell>
                      <TableCell align="right">Qty</TableCell>
                      <TableCell>Operator</TableCell>
                      <TableCell>Timestamp</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.recent_movements.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} align="center">
                          No movements recorded yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      data.recent_movements.map((mv) => (
                        <TableRow key={mv.id}>
                          <TableCell>
                            <Chip
                              label={mv.action}
                              size="small"
                              color={mv.action === "LOAD" ? "success" : "warning"}
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>
                            {mv.from_location_code} → {mv.to_location_code}
                          </TableCell>
                          <TableCell>{mv.pallet_number}</TableCell>
                          <TableCell>{mv.item_name}</TableCell>
                          <TableCell align="right">{mv.quantity}</TableCell>
                          <TableCell>{mv.performed_by_username ?? "-"}</TableCell>
                          <TableCell>
                            {new Date(mv.created_at).toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}

function StatCard({
  label,
  value,
  color = "text.primary",
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <Card>
      <CardContent sx={{ p: 2 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={600}>
          {label}
        </Typography>
        <Typography variant="h4" fontWeight={800} sx={{ color, mt: 0.5 }}>
          {value}
        </Typography>
      </CardContent>
    </Card>
  );
}
