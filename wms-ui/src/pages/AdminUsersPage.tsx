import React, { useCallback, useEffect, useState } from "react";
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
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { UserPlus } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import type { Role, User } from "../types";

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    severity: "success" | "error";
    text: string;
  } | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<Role>("TECHNICIAN");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const list = await api.listUsers();
      setUsers(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const created = await api.createUser({
        username: newUsername.trim(),
        password: newPassword,
        role: newRole,
      });
      setCreateOpen(false);
      setNewUsername("");
      setNewPassword("");
      setNewRole("TECHNICIAN");
      setFeedback({
        severity: "success",
        text: `User '${created.username}' created with role ${created.role}.`,
      });
      await loadUsers();
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : "Failed to create user."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleRoleChange = async (target: User, role: Role) => {
    try {
      const updated = await api.updateUser(target.id, { role });
      setFeedback({
        severity: "success",
        text: `Updated role for '${updated.username}' to ${updated.role}.`,
      });
      await loadUsers();
    } catch (err) {
      setFeedback({
        severity: "error",
        text: err instanceof Error ? err.message : "Failed to update role.",
      });
    }
  };

  const handleToggleActive = async (target: User) => {
    try {
      const updated = await api.updateUser(target.id, {
        is_active: !target.is_active,
      });
      setFeedback({
        severity: "success",
        text: updated.is_active
          ? `Restored access for '${updated.username}'.`
          : `Removed access for '${updated.username}'.`,
      });
      await loadUsers();
    } catch (err) {
      setFeedback({
        severity: "error",
        text: err instanceof Error ? err.message : "Failed to update access.",
      });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    setResetting(true);
    try {
      const res = await api.resetUserPassword(resetTarget.id, resetPassword);
      setResetTarget(null);
      setResetPassword("");
      setFeedback({ severity: "success", text: res.detail });
      await loadUsers();
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : "Failed to reset password."
      );
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteUser(deleteTarget.id);
      setFeedback({
        severity: "success",
        text: `Deleted user '${deleteTarget.username}'.`,
      });
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      setFeedback({
        severity: "error",
        text: err instanceof Error ? err.message : "Failed to delete user.",
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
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
          <Typography variant="h5">User Administration</Typography>
          <Typography variant="body2" color="text.secondary">
            Create accounts, assign roles, reset passwords, and remove user access.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<UserPlus size={18} />}
          onClick={() => {
            setCreateError(null);
            setCreateOpen(true);
          }}
        >
          Create User
        </Button>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}
      {feedback && (
        <Alert severity={feedback.severity} onClose={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      <Card>
        <CardContent sx={{ p: { xs: 1.5, sm: 2.5 } }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Username</TableCell>
                  <TableCell>Role</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <TableRow key={u.id}>
                      <TableCell sx={{ fontWeight: 600 }}>
                        {u.username}
                        {isSelf && (
                          <Chip label="You" size="small" sx={{ ml: 1 }} />
                        )}
                      </TableCell>
                      <TableCell>
                        <Select
                          size="small"
                          value={u.role}
                          disabled={isSelf}
                          aria-label={`Role for ${u.username}`}
                          onChange={(e) =>
                            void handleRoleChange(u, e.target.value as Role)
                          }
                        >
                          <MenuItem value="TECHNICIAN">Technician</MenuItem>
                          <MenuItem value="AUDITOR">Auditor</MenuItem>
                          <MenuItem value="ADMIN">Admin</MenuItem>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={u.is_active ? "ACTIVE" : "DISABLED"}
                          color={u.is_active ? "success" : "default"}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Stack
                          direction="row"
                          spacing={1}
                          justifyContent="flex-end"
                          flexWrap="wrap"
                          useFlexGap
                        >
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() => {
                              setResetError(null);
                              setResetPassword("");
                              setResetTarget(u);
                            }}
                          >
                            Reset Password
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color={u.is_active ? "warning" : "success"}
                            disabled={isSelf}
                            onClick={() => void handleToggleActive(u)}
                          >
                            {u.is_active ? "Disable" : "Enable"}
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            disabled={isSelf}
                            onClick={() => setDeleteTarget(u)}
                          >
                            Delete
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <Dialog
        open={createOpen}
        onClose={creating ? undefined : () => setCreateOpen(false)}
        fullWidth
        maxWidth="xs"
      >
        <form onSubmit={handleCreate}>
          <DialogTitle>Create User Account</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              {createError && <Alert severity="error">{createError}</Alert>}
              <TextField
                label="Username"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
                fullWidth
                autoFocus
              />
              <TextField
                label="Password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                helperText="Minimum 8 characters"
                required
                fullWidth
              />
              <FormControl fullWidth>
                <InputLabel id="new-user-role-label">Role</InputLabel>
                <Select
                  labelId="new-user-role-label"
                  label="Role"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as Role)}
                >
                  <MenuItem value="TECHNICIAN">Technician</MenuItem>
                  <MenuItem value="AUDITOR">Auditor</MenuItem>
                  <MenuItem value="ADMIN">Admin</MenuItem>
                </Select>
              </FormControl>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={creating}>
              {creating ? "Creating..." : "Create"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(resetTarget)}
        onClose={resetting ? undefined : () => setResetTarget(null)}
        fullWidth
        maxWidth="xs"
      >
        <form onSubmit={handleResetPassword}>
          <DialogTitle>Reset Password: {resetTarget?.username}</DialogTitle>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 1 }}>
              {resetError && <Alert severity="error">{resetError}</Alert>}
              <TextField
                label="New password"
                type="password"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                helperText="Minimum 8 characters. Active sessions will be signed out."
                required
                fullWidth
                autoFocus
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setResetTarget(null)} disabled={resetting}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={resetting}>
              {resetting ? "Saving..." : "Update Password"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={deleting ? undefined : () => setDeleteTarget(null)}
        fullWidth
        maxWidth="xs"
      >
        <DialogTitle>Remove User Account</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Permanently delete user <strong>{deleteTarget?.username}</strong>?
            Historical warehouse audit entries will be preserved.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteConfirm}
            disabled={deleting}
          >
            {deleting ? "Deleting..." : "Delete User"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
