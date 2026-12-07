import { useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { compressImage } from '../lib/compressImage';

export default function ProfileTab({
  user,
  items = [],
  theme,
  onToggleTheme,
  onLogout,
  onAvatarChange,
}) {
  const initialDisplayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'ClosetAI Member';

  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(initialDisplayName);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState('');

  const [avatarUrl, setAvatarUrl] = useState(user?.user_metadata?.avatar_url || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState('');
  const fileInputRef = useRef(null);

  const [showAbout, setShowAbout] = useState(false);

  const initial = displayName.trim().charAt(0).toUpperCase() || 'U';

  const handleSaveName = async (e) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameError('Name cannot be empty.');
      return;
    }

    setSavingName(true);
    setNameError('');

    const { error } = await supabase.auth.updateUser({
      data: { full_name: trimmed },
    });

    setSavingName(false);

    if (error) {
      setNameError(error.message || 'Could not update name.');
      return;
    }

    setDisplayName(trimmed);
    setIsEditingName(false);
  };

  const handleAvatarUpload = async (e) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile || !user?.id) return;

    if (rawFile.size > 10 * 1024 * 1024) {
      setAvatarError('Image is too large. Max size is 10 MB.');
      return;
    }

    setUploadingAvatar(true);
    setAvatarError('');

    try {
      // Compress to lightweight 400px WebP (~15-30 KB)
      const compressed = await compressImage(rawFile, 400, 0.8);
      const filePath = `${user.id}/avatar.webp`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, compressed, {
          upsert: true,
          contentType: 'image/webp',
        });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
      // Cache-busting query param so replaced photo refreshes immediately
      const freshUrl = `${data.publicUrl}?t=${Date.now()}`;

      const { error: updateError } = await supabase.auth.updateUser({
        data: { avatar_url: freshUrl },
      });

      if (updateError) throw updateError;

      setAvatarUrl(freshUrl);
      if (onAvatarChange) onAvatarChange(freshUrl);
    } catch (err) {
      setAvatarError(err.message || 'Failed to upload profile picture.');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  // Compute quick wardrobe stats
  const totalItems = items.length;
  const uniqueCategories = new Set(items.map((i) => i.category).filter(Boolean)).size;

  const colorCounts = items.reduce((acc, item) => {
    if (item.color) acc[item.color] = (acc[item.color] || 0) + 1;
    return acc;
  }, {});
  const topColor =
    Object.entries(colorCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

  const joinedDate = user?.created_at
    ? new Date(user.created_at).toLocaleDateString(undefined, {
        month: 'short',
        year: 'numeric',
      })
    : 'Recently';

  return (
    <section className="profile-section">
      {/* User Identity Card */}
      <div className="profile-card">
        <div className="profile-avatar-wrap">
          <div className="profile-avatar-lg">
            {avatarUrl ? (
              <img src={avatarUrl} alt={displayName} className="profile-avatar-img" />
            ) : (
              initial
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarUpload}
            style={{ display: 'none' }}
          />

          <button
            type="button"
            className="avatar-action-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingAvatar}
          >
            {uploadingAvatar
              ? 'Saving...'
              : avatarUrl
              ? 'Replace Photo'
              : 'Add Photo'}
          </button>
        </div>

        <div className="profile-identity">
          {!isEditingName ? (
            <div className="profile-name-row">
              <h2>{displayName}</h2>
              <button
                type="button"
                className="rename-btn"
                onClick={() => {
                  setNameInput(displayName);
                  setNameError('');
                  setIsEditingName(true);
                }}
                aria-label="Rename username"
                title="Rename username"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
                <span>Edit</span>
              </button>
            </div>
          ) : (
            <form className="rename-form" onSubmit={handleSaveName}>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={40}
                placeholder="Enter your name"
                autoFocus
                disabled={savingName}
              />
              <div className="rename-actions">
                <button type="submit" className="rename-save-btn" disabled={savingName}>
                  {savingName ? 'Saving...' : 'Save'}
                </button>
                <button
                  type="button"
                  className="rename-cancel-btn"
                  onClick={() => {
                    setIsEditingName(false);
                    setNameError('');
                  }}
                  disabled={savingName}
                >
                  Cancel
                </button>
              </div>
              {nameError && <span className="rename-error">{nameError}</span>}
            </form>
          )}

          <p>{user?.email}</p>
          <span className="member-pill">Member since {joinedDate}</span>
          {avatarError && <span className="rename-error">{avatarError}</span>}
        </div>
      </div>

      {/* Wardrobe Stats */}
      <div className="profile-stats-grid">
        <div className="stat-box">
          <strong>{totalItems}</strong>
          <span>Total Items</span>
        </div>
        <div className="stat-box">
          <strong>{uniqueCategories}</strong>
          <span>Categories</span>
        </div>
        <div className="stat-box">
          <strong>{topColor}</strong>
          <span>Top Color</span>
        </div>
      </div>

      {/* Preferences */}
      <div className="profile-settings-card">
        <h3>Preferences</h3>

        <div className="setting-row">
          <div>
            <strong>Appearance</strong>
            <p>Switch between light and dark mode</p>
          </div>
          <button
            type="button"
            className={`theme-toggle ${theme === 'dark' ? 'is-dark' : ''}`}
            onClick={onToggleTheme}
            aria-label="Toggle dark mode"
          >
            <span className="toggle-thumb" />
            <span className="toggle-label">{theme === 'dark' ? 'Dark' : 'Light'}</span>
          </button>
        </div>
      </div>

      {/* Expandable About Section */}
      <div className="profile-settings-card about-card">
        <button
          type="button"
          className="about-trigger"
          onClick={() => setShowAbout((prev) => !prev)}
          aria-expanded={showAbout}
        >
          <span>About</span>
          <svg
            className={`about-chevron ${showAbout ? 'open' : ''}`}
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {showAbout && (
          <div className="about-content">
            <div className="about-dev-row">
              <div>
                <span className="about-label">Developed by</span>
                <strong className="about-dev-name">Yadnesh Bansode</strong>
              </div>

              <a
                href="https://github.com/bansodeyadnesh-RE-DBG"
                target="_blank"
                rel="noopener noreferrer"
                className="github-link-btn"
                aria-label="Yadnesh Bansode GitHub Profile"
                title="View GitHub Profile"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 0.297C5.37 0.297 0 5.67 0 12.297c0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.385-1.335-1.755-1.335-1.755-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
                <span>GitHub</span>
              </a>
            </div>

            <p className="about-brief">
              ClosetAI is a smart digital wardrobe built to organize your outfits effortlessly.
              Upload photos of your clothes and let AI automatically tag categories, colors,
              patterns, and styling notes in seconds. Filter your collection anytime and generate
              tailored outfit combinations matched to the weather and occasion.
            </p>
          </div>
        )}
      </div>

      {/* Account Actions */}
      <div className="profile-actions">
        <button type="button" className="logout-button-full" onClick={onLogout}>
          Log out
        </button>
      </div>
    </section>
  );
}