import { useEffect, useState } from "react";
import { UserRound, LockKeyhole, Save } from "lucide-react";
import { apiRequest } from "../services/api";
import { useAuth } from "../context/AuthContext";
import "../styles/landlord-profile.css";

export default function LandlordProfilePage() {
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState({
    full_name: "",
    email: "",
    phone_number: "",
  });
  const [passwords, setPasswords] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [profileMessage, setProfileMessage] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setProfile({
        full_name: user.full_name || "",
        email: user.email || "",
        phone_number: user.phone_number || "",
      });
    }
  }, [user]);

  function handleProfileChange(event) {
    setProfile({ ...profile, [event.target.name]: event.target.value });
  }

  function handlePasswordChange(event) {
    setPasswords({ ...passwords, [event.target.name]: event.target.value });
  }

  async function saveProfile(event) {
    event.preventDefault();
    setProfileMessage("");
    setProfileError("");
    setSavingProfile(true);

    try {
      const data = await apiRequest("/auth/profile", {
        method: "PUT",
        body: JSON.stringify(profile),
      });
      updateUser(data.user);
      setProfileMessage(data.message || "Profile updated successfully.");
    } catch (error) {
      setProfileError(error.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");

    if (passwords.new_password !== passwords.confirm_password) {
      setPasswordError("The new passwords do not match.");
      return;
    }

    if (passwords.new_password.length < 8) {
      setPasswordError("Your new password must contain at least 8 characters.");
      return;
    }

    setSavingPassword(true);

    try {
      const data = await apiRequest("/auth/change-password", {
        method: "PUT",
        body: JSON.stringify({
          current_password: passwords.current_password,
          new_password: passwords.new_password,
        }),
      });
      setPasswordMessage(data.message || "Password changed successfully.");
      setPasswords({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
    } catch (error) {
      setPasswordError(error.message);
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="landlord-profile">
      <div className="landlord-profile__intro">
        <h2>Profile & settings</h2>
        <p>Manage your personal information and account security.</p>
      </div>

      <section className="landlord-profile__card">
        <div className="landlord-profile__card-heading">
          <div className="landlord-profile__icon"><UserRound size={20} /></div>
          <div>
            <h3>Personal information</h3>
            <p>Update the details associated with your RentWise account.</p>
          </div>
        </div>

        <form onSubmit={saveProfile}>
          <div className="landlord-profile__fields">
            <label>
              Full name
              <input name="full_name" value={profile.full_name} onChange={handleProfileChange} required minLength={2} />
            </label>
            <label>
              Email address
              <input name="email" type="email" value={profile.email} onChange={handleProfileChange} required />
            </label>
            <label>
              Phone number
              <input name="phone_number" type="tel" value={profile.phone_number} onChange={handleProfileChange} placeholder="e.g. 0712345678" />
            </label>
          </div>

          {profileError && <p className="landlord-profile__message error">{profileError}</p>}
          {profileMessage && <p className="landlord-profile__message success">{profileMessage}</p>}

          <button className="landlord-profile__button" type="submit" disabled={savingProfile}>
            <Save size={16} /> {savingProfile ? "Saving..." : "Save changes"}
          </button>
        </form>
      </section>

      <section className="landlord-profile__card">
        <div className="landlord-profile__card-heading">
          <div className="landlord-profile__icon"><LockKeyhole size={20} /></div>
          <div>
            <h3>Change password</h3>
            <p>Use a strong password to keep your account secure.</p>
          </div>
        </div>

        <form onSubmit={savePassword}>
          <div className="landlord-profile__fields">
            <label>
              Current password
              <input name="current_password" type="password" autoComplete="current-password" value={passwords.current_password} onChange={handlePasswordChange} required />
            </label>
            <label>
              New password
              <input name="new_password" type="password" autoComplete="new-password" minLength={8} value={passwords.new_password} onChange={handlePasswordChange} required />
            </label>
            <label>
              Confirm new password
              <input name="confirm_password" type="password" autoComplete="new-password" value={passwords.confirm_password} onChange={handlePasswordChange} required />
            </label>
          </div>

          {passwordError && <p className="landlord-profile__message error">{passwordError}</p>}
          {passwordMessage && <p className="landlord-profile__message success">{passwordMessage}</p>}

          <button className="landlord-profile__button" type="submit" disabled={savingPassword}>
            <LockKeyhole size={16} /> {savingPassword ? "Updating..." : "Update password"}
          </button>
        </form>
      </section>
    </div>
  );
}
