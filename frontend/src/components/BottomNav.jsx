export default function BottomNav({
  activeTab,
  setActiveTab,
  userEmail,
  userName,
  avatarUrl,
  onClosetTabTap,
  isRefreshing,
  refreshMessage,
}) {
  const initial = (userName || userEmail || 'U').trim().charAt(0).toUpperCase();

  return (
    <>
      {refreshMessage && (
        <div className="dock-refresh-toast" role="status" aria-live="polite">
          {refreshMessage}
        </div>
      )}

      <nav className="floating-nav" aria-label="Primary navigation">
        <button
          type="button"
          className={`nav-squircle ${activeTab === 'add' ? 'active' : ''}`}
          onClick={() => setActiveTab('add')}
          aria-label="Add clothing item"
          title="Add Item"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>

        <button
          type="button"
          className={`nav-squircle ${activeTab === 'wardrobe' ? 'active' : ''} ${isRefreshing ? 'is-refreshing' : ''}`}
          onClick={onClosetTabTap}
          aria-label="Wardrobe (double-tap to refresh)"
          title="Wardrobe · Double-tap to refresh"
        >
          {isRefreshing ? (
            <svg className="dock-spin-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
          ) : (
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 7a2 2 0 1 0-2-2" />
              <path d="M12 7v2l8.5 5.2a1.5 1.5 0 0 1-.8 2.8H4.3a1.5 1.5 0 0 1-.8-2.8L12 9" />
            </svg>
          )}
        </button>

        <button
          type="button"
          className={`nav-squircle ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveTab('profile')}
          aria-label="Profile and settings"
          title="Profile"
        >
          <span className="nav-avatar">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Profile" className="nav-avatar-img" />
            ) : (
              initial
            )}
          </span>
        </button>
      </nav>
    </>
  );
}