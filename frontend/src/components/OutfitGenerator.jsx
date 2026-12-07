import { useState } from "react";

function OutfitGenerator({ items, weather, loadingWeather, onLoadWeather }) {
  const [occasion, setOccasion] = useState("casual");
  const [weatherPreference, setWeatherPreference] = useState("mild");
  const [outfits, setOutfits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleGenerate(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setOutfits([]);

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

      setOutfits(data.outfits || []);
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

        <button type="submit" className="primary-button" disabled={loading}>
          {loading ? "Styling..." : "Generate Outfits"}
        </button>
      </form>

      {error && <div className="error-message">{error}</div>}

      <div className="outfit-results">
        {outfits.map((outfit, index) => (
          <article className="outfit-card" key={index}>
            <div className="outfit-card-header">
              <h3>Outfit #{index + 1}</h3>
              <span className="score-badge">{outfit.score}% match</span>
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