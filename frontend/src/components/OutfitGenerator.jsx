import { useEffect, useState } from "react";

const OUTFIT_TTL_MS = 15 * 60 * 1000;

function OutfitGenerator({
  userId,
  items,
  weather,
  loadingWeather,
  onLoadWeather,
  onShareOutfit,
}) {
  const [occasion, setOccasion] = useState("casual");
  const [weatherPreference, setWeatherPreference] = useState("mild");
  const outfitStorageKey = userId ? `closetai_outfits_${userId}` : null;
  const [outfits, setOutfits] = useState(() => {
    if (!outfitStorageKey) return [];
    try {
      const raw = localStorage.getItem(outfitStorageKey);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Date.now() > parsed.expiresAt) {
        localStorage.removeItem(outfitStorageKey);
        return [];
      }
      return Array.isArray(parsed.outfits) ? parsed.outfits : [];
    } catch {
      return [];
    }
  });
  const [showManualBuilder, setShowManualBuilder] = useState(false);
  const [manualTitle, setManualTitle] = useState("");
  const [manualSelectedIds, setManualSelectedIds] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const persistOutfits = (nextOutfits) => {
    setOutfits(nextOutfits);
    if (!outfitStorageKey) return;

    if (nextOutfits.length === 0) {
      localStorage.removeItem(outfitStorageKey);
    } else {
      localStorage.setItem(
        outfitStorageKey,
        JSON.stringify({
          outfits: nextOutfits,
          expiresAt: Date.now() + OUTFIT_TTL_MS,
        })
      );
    }
  };

  const toggleManualItem = (id) => {
    setManualSelectedIds((previousIds) => {
      if (previousIds.includes(id)) {
        return previousIds.filter((itemId) => itemId !== id);
      }
      if (previousIds.length >= 6) return previousIds;
      return [...previousIds, id];
    });
  };

  const handleSaveManualOutfit = () => {
    if (manualSelectedIds.length === 0) return;

    const chosenItems = items.filter((item) =>
      manualSelectedIds.includes(item.id)
    );
    const newManualOutfit = {
      id: `manual-${Date.now()}`,
      isManual: true,
      title: manualTitle.trim() || "Custom Outfit",
      items: chosenItems,
      reasons: ["Manually styled from your wardrobe."],
    };

    persistOutfits([newManualOutfit, ...outfits]);
    setManualTitle("");
    setManualSelectedIds([]);
    setShowManualBuilder(false);
  };

  const handleDeleteManualOutfit = (outfitId) => {
    persistOutfits(outfits.filter((outfit) => outfit.id !== outfitId));
  };

  useEffect(() => {
    if (!outfitStorageKey || outfits.length === 0) return;

    const raw = localStorage.getItem(outfitStorageKey);
    if (!raw) return;

    let expiresAt;
    try {
      ({ expiresAt } = JSON.parse(raw));
    } catch {
      localStorage.removeItem(outfitStorageKey);
      setOutfits([]);
      return;
    }

    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      localStorage.removeItem(outfitStorageKey);
      setOutfits([]);
      return;
    }

    const timer = setTimeout(() => {
      localStorage.removeItem(outfitStorageKey);
      setOutfits([]);
    }, remaining);

    return () => clearTimeout(timer);
  }, [outfits, outfitStorageKey]);

  async function handleGenerate(event) {
    event?.preventDefault();
    setLoading(true);
    setError("");

    try {
      const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8000";
      const response = await fetch(`${apiUrl}/api/recommend-outfits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map(({ id, name, category, color, pattern, imageUrl }) => ({
            id,
            name,
            category,
            color,
            pattern,
            imageUrl,
          })),
          occasion,
          weather: weather?.summary || weatherPreference,
          limit: 3,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || "Could not generate outfits.");
      }

      persistOutfits([
        ...outfits.filter((outfit) => outfit.isManual),
        ...(data.outfits || []),
      ]);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="outfit-section">
      <div className="section-title">
        <p className="eyebrow">AI STYLIST</p>
        <h2>Outfit Generator</h2>
      </div>

      <form onSubmit={handleGenerate} className="outfit-controls">
        <div className="form-group">
          <label>Occasion</label>
          <select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
            <option value="casual">Casual</option>
            <option value="smart_casual">Smart Casual</option>
            <option value="formal">Formal</option>
            <option value="streetwear">Streetwear</option>
          </select>
        </div>

        <div className="form-group">
          <label>Weather</label>
          <select
            value={weatherPreference}
            onChange={(e) => setWeatherPreference(e.target.value)}
          >
            <option value="hot">Hot</option>
            <option value="mild">Mild</option>
            <option value="cold">Cold</option>
          </select>
        </div>

        <div className="weather-context-bar">
          {weather ? (
            <span className="weather-pill" title={weather.summary}>
              {weather.icon} {weather.temp}°C · {weather.label}
              {weather.humidity >= 70 ? ` · ${weather.humidity}% humidity` : ""}
            </span>
          ) : (
            <button
              type="button"
              className="weather-enable-btn"
              onClick={onLoadWeather}
              disabled={loadingWeather}
            >
              {loadingWeather ? "Detecting weather..." : "📍 Use live weather"}
            </button>
          )}
        </div>

        <div className="outfit-control-actions">
          <button type="submit" className="primary-button" disabled={loading}>
            {loading ? "Styling..." : "Generate Outfits"}
          </button>
          <button
            type="button"
            className={`manual-outfit-trigger ${showManualBuilder ? "active" : ""}`}
            onClick={() => setShowManualBuilder((previous) => !previous)}
            disabled={items.length === 0}
          >
            {showManualBuilder ? "Close Builder" : "+ Build Outfit"}
          </button>
        </div>
      </form>

      {showManualBuilder && (
        <div className="manual-builder-panel">
          <div className="manual-builder-top">
            <input
              type="text"
              className="manual-title-input"
              placeholder="Outfit name (optional, e.g. College Fit)"
              value={manualTitle}
              onChange={(event) => setManualTitle(event.target.value)}
              maxLength={40}
            />
            <div className="manual-builder-actions">
              <span className="manual-count">
                {manualSelectedIds.length}/6 selected
              </span>
              <button
                type="button"
                className="manual-save-btn"
                onClick={handleSaveManualOutfit}
                disabled={manualSelectedIds.length === 0}
              >
                Save Outfit
              </button>
            </div>
          </div>
          <div className="manual-picker-grid">
            {items.map((item) => {
              const isSelected = manualSelectedIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`manual-picker-card ${isSelected ? "selected" : ""}`}
                  onClick={() => toggleManualItem(item.id)}
                >
                  {(item.image_url || item.imageUrl) && (
                    <img
                      src={item.image_url || item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                    />
                  )}
                  <div className="manual-picker-meta">
                    <strong>{item.name}</strong>
                    <span>{item.color || item.category}</span>
                  </div>
                  {isSelected && (
                    <span className="manual-check-badge">✓</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && <div className="error-message">{error}</div>}

      {outfits.some((outfit) => !outfit.isManual) && (
        <div className="outfits-toolbar">
          <span className="outfits-toolbar-label">Generated Outfits</span>
          <button
            type="button"
            className="regenerate-outfits-btn"
            onClick={() => handleGenerate()}
            disabled={loading}
          >
            {loading ? "Regenerating..." : "↻ Regenerate Outfits"}
          </button>
        </div>
      )}

      <div className="outfit-results">
        {outfits.map((outfit, index) => (
          <article className="outfit-card" key={index}>
            <div className="outfit-card-header">
              <h3>{outfit.isManual ? outfit.title : `Outfit #${index + 1}`}</h3>
              <div className="outfit-card-actions">
                <span
                  className={`match-badge ${outfit.isManual ? "custom-badge" : ""}`}
                >
                  {outfit.isManual ? "Custom" : `${outfit.score}% match`}
                </span>
                <button
                  type="button"
                  className="share-outfit-btn"
                  onClick={() => onShareOutfit(outfit, index)}
                >
                  Share to Chat
                </button>
                {outfit.isManual && (
                  <button
                    type="button"
                    className="delete-outfit-btn"
                    onClick={() => handleDeleteManualOutfit(outfit.id)}
                    title="Delete custom outfit"
                    aria-label="Delete custom outfit"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>

            <div className="outfit-items-row">
              {outfit.items.map((item) => (
                <div className="outfit-item-mini" key={item.id}>
                  {item.imageUrl && <img src={item.imageUrl} alt={item.name} />}
                  <strong>{item.name}</strong>
                  <span>{item.color || item.category}</span>
                </div>
              ))}
            </div>

            <ul className="outfit-reasons">
              {outfit.reasons.map((reason, i) => (
                <li key={i}>{reason}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}

export default OutfitGenerator;