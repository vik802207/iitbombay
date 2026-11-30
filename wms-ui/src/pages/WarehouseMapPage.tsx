import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import {
  ArrowLeftRight,
  CheckCircle2,
  Package,
  PackageMinus,
  PackagePlus,
  RefreshCw,
} from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { LoadPalletDialog } from "../components/LoadPalletDialog";
import { POLL_INTERVAL_MS } from "../config";
import type { FloorCell, LoadPalletPayload, WarehouseMapResponse } from "../types";

export function WarehouseMapPage() {
  const { user } = useAuth();
  const canOperate = user?.role === "TECHNICIAN" || user?.role === "ADMIN";

  const [data, setData] = useState<WarehouseMapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    severity: "success" | "error";
    text: string;
  } | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>("A1");
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");

  const [loadOpen, setLoadOpen] = useState(false);
  const [loadInitialLocation, setLoadInitialLocation] = useState("");
  const [unloadTarget, setUnloadTarget] = useState<FloorCell | null>(null);
  const [unloading, setUnloading] = useState(false);

  const fetchMap = useCallback(async (silent = false) => {
    try {
      const res = await api.getWarehouseMap();
      setData(res);
      setError(null);
      setLastSyncedAt(new Date().toLocaleTimeString());
    } catch (err) {
      if (!silent || !data) {
        setError(
          err instanceof Error ? err.message : "Failed to load warehouse map."
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMap(false);
  }, [fetchMap]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchMap(true);
      }
    }, POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchMap(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fetchMap]);

  const freeStorageCells = useMemo(
    () =>
      (data?.grid ?? []).filter(
        (cell) => cell.kind === "STORAGE" && !cell.occupied
      ),
    [data]
  );

  const selectedCell = useMemo(
    () =>
      (data?.grid ?? []).find((cell) => cell.code === selectedCode) ??
      data?.grid[0] ??
      null,
    [data, selectedCode]
  );

  const handleOpenLoad = (preferredCode = "") => {
    setLoadInitialLocation(preferredCode);
    setLoadOpen(true);
  };

  const handleLoadSubmit = async (payload: LoadPalletPayload) => {
    const res = await api.loadPallet(payload);
    setSelectedCode(payload.destination_location);
    setFeedback({ severity: "success", text: res.message });
    await fetchMap(true);
  };

  const handleUnloadConfirm = async () => {
    if (!unloadTarget) return;
    setUnloading(true);
    try {
      const res = await api.unloadPallet(unloadTarget.code);
      setFeedback({ severity: "success", text: res.message });
      setUnloadTarget(null);
      await fetchMap(true);
    } catch (err) {
      setFeedback({
        severity: "error",
        text: err instanceof Error ? err.message : "Failed to unload pallet.",
      });
      setUnloadTarget(null);
      await fetchMap(true);
    } finally {
      setUnloading(false);
    }
  };

  if (loading && !data) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Stack spacing={2.5}>
      <Stack
        direction={{ xs: "column", sm: "row" }}
        justifyContent="space-between"
        alignItems={{ xs: "stretch", sm: "center" }}
        spacing={1.5}
      >
        <Box>
          <Typography variant="h5">Warehouse Floor Map (5×5)</Typography>
          <Typography variant="body2" color="text.secondary">
            Transfer Point A1 + 24 Storage Locations • Shuttle{" "}
            <strong>{data?.shuttle.identifier ?? "SH-01"}</strong> (
            {data?.shuttle.status ?? "ONLINE"}, {data?.shuttle.battery_percent ?? "--"}%)
          </Typography>
        </Box>

        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
          <Chip
            icon={<RefreshCw size={14} />}
            label={lastSyncedAt ? `Live sync: ${lastSyncedAt}` : "Live sync"}
            size="small"
            variant="outlined"
          />
          {canOperate ? (
            <Button
              variant="contained"
              startIcon={<PackagePlus size={18} />}
              onClick={() => handleOpenLoad("")}
              disabled={freeStorageCells.length === 0}
            >
              Load Pallet
            </Button>
          ) : (
            <Chip label="Read-only Auditor View" size="small" color="default" />
          )}
        </Stack>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}
      {feedback && (
        <Alert
          severity={feedback.severity}
          onClose={() => setFeedback(null)}
        >
          {feedback.text}
        </Alert>
      )}

      <Grid container spacing={2.5}>
        <Grid item xs={12} md={7} lg={7}>
          <Card>
            <CardContent sx={{ p: { xs: 1.5, sm: 2.5 } }}>
              <Stack
                direction="row"
                spacing={1.5}
                alignItems="center"
                justifyContent="space-between"
                flexWrap="wrap"
                useFlexGap
                sx={{ mb: 2 }}
              >
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Chip
                    size="small"
                    icon={<ArrowLeftRight size={15} />}
                    label="A1: Transfer Point"
                    sx={{
                      bgcolor: "#fef3c7",
                      color: "#92400e",
                      border: "1px solid #f59e0b",
                      fontWeight: 600,
                    }}
                  />
                  <Chip
                    size="small"
                    icon={<CheckCircle2 size={15} />}
                    label={`Free Storage (${data?.summary.free ?? 0})`}
                    sx={{
                      bgcolor: "#dcfce7",
                      color: "#14532d",
                      border: "1px solid #15803d",
                      fontWeight: 600,
                    }}
                  />
                  <Chip
                    size="small"
                    icon={<Package size={15} />}
                    label={`Occupied Storage (${data?.summary.occupied ?? 0})`}
                    sx={{
                      bgcolor: "#fee2e2",
                      color: "#7f1d1d",
                      border: "1px solid #b91c1c",
                      fontWeight: 600,
                    }}
                  />
                </Stack>
              </Stack>

              <Box
                role="grid"
                aria-label="5 by 5 warehouse floor grid"
                sx={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                  gap: { xs: 0.75, sm: 1.25 },
                }}
              >
                {(data?.grid ?? []).map((cell) => {
                  const isTransfer = cell.kind === "TRANSFER";
                  const isSelected = selectedCell?.code === cell.code;

                  let bgColor = "#dcfce7";
                  let borderColor = "#15803d";
                  let textColor = "#14532d";
                  let stateText = "FREE";
                  let ariaLabel = `Location ${cell.code}: Free storage`;

                  if (isTransfer) {
                    bgColor = "#fef3c7";
                    borderColor = "#d97706";
                    textColor = "#92400e";
                    stateText = "TRANSFER";
                    ariaLabel = "Location A1: Transfer point";
                  } else if (cell.occupied && cell.pallet) {
                    bgColor = "#fee2e2";
                    borderColor = "#b91c1c";
                    textColor = "#7f1d1d";
                    stateText = "OCCUPIED";
                    ariaLabel = `Location ${cell.code}: Occupied by ${cell.pallet.pallet_number}`;
                  }

                  return (
                    <Paper
                      key={cell.code}
                      component="button"
                      type="button"
                      onClick={() => setSelectedCode(cell.code)}
                      aria-label={ariaLabel}
                      aria-pressed={isSelected}
                      data-testid={`cell-${cell.code}`}
                      sx={{
                        p: { xs: 0.75, sm: 1.25 },
                        minHeight: { xs: 72, sm: 92 },
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        textAlign: "left",
                        cursor: "pointer",
                        bgcolor: bgColor,
                        color: textColor,
                        border: isSelected
                          ? "3px solid #0f2942"
                          : isTransfer
                            ? `2px dashed ${borderColor}`
                            : `1.5px solid ${borderColor}`,
                        borderRadius: 2,
                        boxShadow: isSelected
                          ? "0 0 0 2px rgba(15, 41, 66, 0.2)"
                          : "none",
                        transition: "transform 0.1s ease, box-shadow 0.1s ease",
                        "&:hover": {
                          transform: "translateY(-1px)",
                        },
                      }}
                    >
                      <Stack
                        direction="row"
                        justifyContent="space-between"
                        alignItems="center"
                        sx={{ width: "100%" }}
                      >
                        <Typography
                          variant="subtitle2"
                          sx={{ fontWeight: 800, fontSize: { xs: "0.8rem", sm: "0.95rem" } }}
                        >
                          {cell.code}
                        </Typography>
                        {isTransfer ? (
                          <ArrowLeftRight size={16} />
                        ) : cell.occupied ? (
                          <Package size={15} />
                        ) : (
                          <CheckCircle2 size={15} />
                        )}
                      </Stack>

                      <Box sx={{ width: "100%", overflow: "hidden" }}>
                        <Typography
                          variant="caption"
                          sx={{
                            display: "block",
                            fontWeight: 700,
                            fontSize: { xs: "0.62rem", sm: "0.72rem" },
                            letterSpacing: "0.02em",
                          }}
                        >
                          {stateText}
                        </Typography>
                        {cell.occupied && cell.pallet && (
                          <Typography
                            variant="caption"
                            noWrap
                            sx={{
                              display: "block",
                              fontSize: { xs: "0.62rem", sm: "0.72rem" },
                              opacity: 0.9,
                            }}
                          >
                            {cell.pallet.pallet_number}
                          </Typography>
                        )}
                        {isTransfer && (
                          <Typography
                            variant="caption"
                            noWrap
                            sx={{
                              display: { xs: "none", sm: "block" },
                              fontSize: "0.68rem",
                              opacity: 0.9,
                            }}
                          >
                            Entry / Exit
                          </Typography>
                        )}
                      </Box>
                    </Paper>
                  );
                })}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={5} lg={5}>
          <Card sx={{ height: "100%" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              {selectedCell ? (
                <Stack spacing={2}>
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                  >
                    <Typography variant="h6">
                      Location {selectedCell.code}
                    </Typography>
                    {selectedCell.kind === "TRANSFER" ? (
                      <Chip
                        label="TRANSFER POINT"
                        size="small"
                        sx={{ bgcolor: "#fef3c7", color: "#92400e", fontWeight: 700 }}
                      />
                    ) : selectedCell.occupied ? (
                      <Chip
                        label="OCCUPIED"
                        size="small"
                        color="error"
                        sx={{ fontWeight: 700 }}
                      />
                    ) : (
                      <Chip
                        label="FREE"
                        size="small"
                        color="success"
                        sx={{ fontWeight: 700 }}
                      />
                    )}
                  </Stack>

                  <Divider />

                  {selectedCell.kind === "TRANSFER" ? (
                    <Stack spacing={1.5}>
                      <Typography variant="body2" color="text.secondary">
                        <strong>A1</strong> is the transient transfer point where
                        pallets enter during <strong>Load</strong> and exit warehouse
                        stock during <strong>Unload</strong>. It never holds persistent
                        storage stock.
                      </Typography>
                      {canOperate && (
                        <Button
                          variant="contained"
                          startIcon={<PackagePlus size={18} />}
                          onClick={() => handleOpenLoad("")}
                          disabled={freeStorageCells.length === 0}
                        >
                          Load New Pallet via A1
                        </Button>
                      )}
                    </Stack>
                  ) : selectedCell.occupied && selectedCell.pallet ? (
                    <Stack spacing={1.5}>
                      <DetailRow
                        label="Pallet number"
                        value={selectedCell.pallet.pallet_number}
                      />
                      <DetailRow
                        label="Barcode"
                        value={selectedCell.pallet.barcode}
                      />
                      <DetailRow
                        label="Item / product"
                        value={selectedCell.pallet.item_name}
                      />
                      <DetailRow
                        label="Quantity"
                        value={String(selectedCell.pallet.quantity)}
                      />
                      <DetailRow
                        label="Loaded by"
                        value={selectedCell.pallet.loaded_by_username ?? "System"}
                      />
                      <DetailRow
                        label="Loaded at"
                        value={new Date(
                          selectedCell.pallet.loaded_at
                        ).toLocaleString()}
                      />

                      {canOperate && (
                        <Box sx={{ pt: 1 }}>
                          <Button
                            variant="contained"
                            color="error"
                            startIcon={<PackageMinus size={18} />}
                            onClick={() => setUnloadTarget(selectedCell)}
                            fullWidth
                          >
                            Unload Pallet
                          </Button>
                        </Box>
                      )}
                    </Stack>
                  ) : (
                    <Stack spacing={1.5}>
                      <Typography variant="body2" color="text.secondary">
                        Storage location <strong>{selectedCell.code}</strong> (Column{" "}
                        {selectedCell.column}, Row {selectedCell.row}) is currently free
                        and ready to receive one pallet.
                      </Typography>
                      {canOperate && (
                        <Button
                          variant="contained"
                          color="success"
                          startIcon={<PackagePlus size={18} />}
                          onClick={() => handleOpenLoad(selectedCell.code)}
                        >
                          Load Pallet into {selectedCell.code}
                        </Button>
                      )}
                    </Stack>
                  )}
                </Stack>
              ) : (
                <Typography color="text.secondary">
                  Select a floor cell to inspect details.
                </Typography>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <LoadPalletDialog
        open={loadOpen}
        freeLocations={freeStorageCells}
        initialLocation={loadInitialLocation}
        onClose={() => setLoadOpen(false)}
        onSubmit={handleLoadSubmit}
      />

      <Dialog
        open={Boolean(unloadTarget)}
        onClose={unloading ? undefined : () => setUnloadTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Confirm Pallet Unload</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Return pallet{" "}
            <strong>{unloadTarget?.pallet?.pallet_number}</strong> (
            {unloadTarget?.pallet?.item_name}) from{" "}
            <strong>{unloadTarget?.code}</strong> to transfer point{" "}
            <strong>A1</strong> and remove it from warehouse stock?
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setUnloadTarget(null)} disabled={unloading}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleUnloadConfirm}
            disabled={unloading}
          >
            {unloading ? "Unloading..." : "Confirm Unload"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" justifyContent="space-between" spacing={2}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" fontWeight={600} textAlign="right">
        {value}
      </Typography>
    </Stack>
  );
}
