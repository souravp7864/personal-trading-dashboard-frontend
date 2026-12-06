import { useState, type FormEvent } from "react";
import { updateProfile, type AuthUser } from "../services/authApi";

interface ProfileModalProps {
  open: boolean;
  currentUser: AuthUser;
  onClose: () => void;
  onUserUpdated: (user: AuthUser) => void;
}

export default function ProfileModal({
  open,
  currentUser,
  onClose,
  onUserUpdated,
}: ProfileModalProps) {
  if (!open) return null;
  return (
    <ProfileDialog
      key={`${currentUser.id}:${currentUser.displayName || ""}`}
      currentUser={currentUser}
      onClose={onClose}
      onUserUpdated={onUserUpdated}
    />
  );
}

function ProfileDialog({
  currentUser,
  onClose,
  onUserUpdated,
}: Omit<ProfileModalProps, "open">) {
  const [displayName, setDisplayName] = useState(currentUser.displayName || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (newPassword || confirmPassword || currentPassword) {
      if (!currentPassword) {
        setError("Please enter your current password.");
        return;
      }
      if (newPassword.length < 6) {
        setError("New password must be at least 6 characters.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("New password and confirmation do not match.");
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await updateProfile({
        displayName: displayName.trim(),
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      onUserUpdated(updated);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMsg(
        newPassword ? "Profile name and password updated." : "Profile name updated."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="user-mgmt-modal profile-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <span className="settings-title">My Profile</span>
          <button className="settings-close-btn" onClick={onClose} title="Close">
            ✕
          </button>
        </div>

        <div className="user-mgmt-body">
          {error && <div className="user-mgmt-alert error">{error}</div>}
          {successMsg && <div className="user-mgmt-alert success">{successMsg}</div>}

          <form onSubmit={handleSubmit} className="profile-form">
            <div className="profile-field">
              <label>Username (Fixed)</label>
              <input
                type="text"
                value={currentUser.username}
                disabled
                readOnly
                className="profile-input-fixed"
              />
            </div>

            <div className="profile-field">
              <label>Role</label>
              <div>
                <span
                  className={`user-role-badge ${
                    currentUser.role === "SUPER_ADMIN" ? "super" : "admin"
                  }`}
                >
                  {currentUser.role === "SUPER_ADMIN" ? "SUPER ADMIN" : "ADMIN"}
                </span>
              </div>
            </div>

            <div className="profile-field">
              <label htmlFor="profile-display-name">Display Name</label>
              <input
                id="profile-display-name"
                type="text"
                placeholder="Enter your name"
                value={displayName}
                maxLength={48}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </div>

            <div className="profile-section-divider">Change Password (Optional)</div>

            <div className="profile-field">
              <label htmlFor="profile-cur-pw">Current Password</label>
              <input
                id="profile-cur-pw"
                type="password"
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div className="profile-field">
              <label htmlFor="profile-new-pw">New Password</label>
              <input
                id="profile-new-pw"
                type="password"
                placeholder="Min 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <div className="profile-field">
              <label htmlFor="profile-confirm-pw">Confirm New Password</label>
              <input
                id="profile-confirm-pw"
                type="password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <div className="profile-actions">
              <button type="button" className="profile-cancel-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="user-mgmt-add-btn" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
