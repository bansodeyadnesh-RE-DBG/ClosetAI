export default function ProfileTab({ user, items = [], theme, onToggleTheme, onLogout }) {
  const displayName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.display_name ||
    user?.user_metadata?.name ||
    user?.email?.split('@')[0] ||
    'ClosetAI Member';

  const initial = displayName.charAt(0).toUpperCase();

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
        <div className="profile-avatar-lg">{initial}</div>
        <div className="profile-identity">
          <h2>{displayName}</h2>
          <p>{user?.email}</p>
          <span className="member-pill">Member since {joinedDate}</span>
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

      {/* Account Actions */}
      <div className="profile-actions">
        <button type="button" className="logout-button-full" onClick={onLogout}>
          Log out
        </button>
      </div>
    </section>
  );
}