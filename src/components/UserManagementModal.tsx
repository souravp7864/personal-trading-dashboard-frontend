import { useState, useEffect, type FormEvent } from "react";
import {
  fetchUsers,
  createUser,
  deleteUser,
  type AuthUser,
  type UserRole,
} from "../services/authApi";

interface UserManagementModalProps {
  open: boolean;
  currentUser: AuthUser;
  onClose: () => void;
}

export default function UserManagementModal({
  open,
  currentUser,
  onClose,
}: UserManagementModalProps) {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("ADMIN");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || currentUser.role !== "SUPER_ADMIN") return;
    let cancelled = false;
    fetchUsers()
      .then((list) => {
        if (!cancelled) {
          setUsers(list);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load users.");
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, currentUser.role]);

  if (!open || currentUser.role !== "SUPER_ADMIN") return null;

  const handleAddUser = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!username.trim() || !password) {
      setError("Username and password are required.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createUser({
        username: username.trim(),
        password,
        role,
      });
      setUsers((prev) => [...prev, created]);
      setUsername("");
      setPassword("");
      setRole("ADMIN");
      setSuccessMsg(`User "${created.username}" (${created.role}) created.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteUser = async (u: AuthUser) => {
    setError(null);
    setSuccessMsg(null);
    try {
      await deleteUser(u.id);
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
      setSuccessMsg(`User "${u.username}" removed.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete user.");
    }
  };

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="user-mgmt-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <span className="settings-title">User Management (Super Admin)</span>
          <button className="settings-close-btn" onClick={onClose} title="Close">
            ✕
          </button>
        </div>

        <div className="user-mgmt-body">
          {error && <div className="user-mgmt-alert error">{error}</div>}
          {successMsg && <div className="user-mgmt-alert success">{successMsg}</div>}

          <form onSubmit={handleAddUser} className="user-mgmt-form">
            <div className="user-mgmt-form-title">Add New User</div>
            <div className="user-mgmt-grid">
              <input
                type="text"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <input
                type="password"
                placeholder="Password (min 6 chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
              >
                <option value="ADMIN">ADMIN</option>
                <option value="SUPER_ADMIN">SUPER ADMIN</option>
              </select>
              <button
                type="submit"
                className="user-mgmt-add-btn"
                disabled={submitting}
              >
                {submitting ? "Adding..." : "Add User"}
              </button>
            </div>
          </form>

          <div className="user-mgmt-list-header">
            <span>Registered Users ({users.length})</span>
          </div>

          {loading ? (
            <div className="user-mgmt-empty">Loading users...</div>
          ) : (
            <div className="user-mgmt-list">
              {users.map((u) => (
                <div key={u.id} className="user-mgmt-row">
                  <div className="user-mgmt-info">
                    <span className="user-mgmt-name">{u.username}</span>
                    <span
                      className={`user-role-badge ${
                        u.role === "SUPER_ADMIN" ? "super" : "admin"
                      }`}
                    >
                      {u.role === "SUPER_ADMIN" ? "SUPER ADMIN" : "ADMIN"}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="user-mgmt-delete-btn"
                    disabled={u.id === currentUser.id}
                    title={
                      u.id === currentUser.id
                        ? "Cannot delete active user"
                        : "Remove user"
                    }
                    onClick={() => handleDeleteUser(u)}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
