export default function BottomNav({
  activeTab,
  setActiveTab,
  userEmail,
  userName,
  avatarUrl,
}) {
  const initial = (userName || userEmail || 'U').trim().charAt(0).toUpperCase();

  return (
    <nav className="floating-nav" aria-label="Primary navigation">
      {/* Left: Add Clothing */}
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

      {/* Middle (Default): My Wardrobe */}
      <button
        type="button"
        className={`nav-squircle ${activeTab === 'wardrobe' ? 'active' : ''}`}
        onClick={() => setActiveTab('wardrobe')}
        aria-label="My Wardrobe"
        title="My Wardrobe"
      >
        <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 7a2 2 0 1 0-2-2" />
          <path d="M12 7v2l8.5 5.2a1.5 1.5 0 0 1-.8 2.8H4.3a1.5 1.5 0 0 1-.8-2.8L12 9" />
        </svg>
      </button>

      {/* Right: Profile & Settings */}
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
  );
}