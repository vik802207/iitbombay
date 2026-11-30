import React, { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import type { FloorCell, LoadPalletPayload } from "../types";

interface LoadPalletDialogProps {
  open: boolean;
  freeLocations: FloorCell[];
  initialLocation: string;
  onClose: () => void;
  onSubmit: (payload: LoadPalletPayload) => Promise<void>;
}

export function LoadPalletDialog({
  open,
  freeLocations,
  initialLocation,
  onClose,
  onSubmit,
}: LoadPalletDialogProps) {
  const [palletNumber, setPalletNumber] = useState("");
  const [barcode, setBarcode] = useState("");
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [destination, setDestination] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPalletNumber("");
      setBarcode("");
      setItemName("");
      setQuantity("1");
      setError(null);
      const hasInitial = freeLocations.some((c) => c.code === initialLocation);
      setDestination(
        hasInitial ? initialLocation : freeLocations[0]?.code ?? ""
      );
    }
  }, [open, initialLocation, freeLocations]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedQty = Number(quantity);
    if (!palletNumber.trim() || !barcode.trim() || !itemName.trim()) {
      setError("Pallet number, barcode, and item/product name are required.");
      return;
    }
    if (!Number.isInteger(parsedQty) || parsedQty < 1) {
      setError("Quantity must be a whole number of at least 1.");
      return;
    }
    if (!destination) {
      setError("Select a free destination storage location.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        pallet_number: palletNumber.trim(),
        barcode: barcode.trim(),
        item_name: itemName.trim(),
        quantity: parsedQty,
        destination_location: destination,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pallet.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="sm">
      <form onSubmit={handleSubmit}>
        <DialogTitle>Load Pallet via Transfer Point A1</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Submitting palletizes cargo at <strong>A1</strong> and transfers it
              immediately to the selected storage location.
            </Typography>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Pallet number"
              placeholder="e.g. PLT-2045"
              value={palletNumber}
              onChange={(e) => setPalletNumber(e.target.value)}
              required
              fullWidth
              autoFocus
            />
            <TextField
              label="Barcode"
              placeholder="e.g. BC-994021"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              required
              fullWidth
            />
            <TextField
              label="Item / product name"
              placeholder="e.g. Precision Stepper Motor"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              required
              fullWidth
            />
            <TextField
              label="Quantity"
              type="number"
              inputProps={{ min: 1, step: 1 }}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
              fullWidth
            />
            <FormControl fullWidth required>
              <InputLabel id="destination-location-label">
                Destination storage location
              </InputLabel>
              <Select
                labelId="destination-location-label"
                label="Destination storage location"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                disabled={freeLocations.length === 0}
              >
                {freeLocations.map((cell) => (
                  <MenuItem key={cell.code} value={cell.code}>
                    {cell.code} (Column {cell.column}, Row {cell.row} — Free)
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            {freeLocations.length === 0 && (
              <Alert severity="warning">
                All 24 storage locations are currently occupied. Unload a pallet first.
              </Alert>
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={submitting || freeLocations.length === 0}
          >
            {submitting ? "Transferring..." : "Confirm Load"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
