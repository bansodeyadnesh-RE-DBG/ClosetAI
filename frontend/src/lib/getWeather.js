function describeWeatherCode(code) {
  if (code === 0) return { label: 'Clear', icon: '☀️', isRaining: false };
  if (code <= 3) return { label: 'Partly Cloudy', icon: '⛅', isRaining: false };
  if (code <= 48) return { label: 'Foggy', icon: '🌫️', isRaining: false };
  if (code <= 67) return { label: 'Rainy', icon: '🌧️', isRaining: true };
  if (code <= 77) return { label: 'Snowy', icon: '❄️', isRaining: false };
  if (code <= 82) return { label: 'Rain Showers', icon: '🌦️', isRaining: true };
  return { label: 'Thunderstorm', icon: '⛈️', isRaining: true };
}

export function fetchLiveWeather() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const { latitude, longitude } = coords;
          const url =
            `https://api.open-meteo.com/v1/forecast` +
            `?latitude=${latitude}&longitude=${longitude}` +
            `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code` +
            `&timezone=auto`;

          const res = await fetch(url);
          if (!res.ok) throw new Error('Weather fetch failed');

          const data = await res.json();
          const cur = data.current;
          const temp = Math.round(cur.temperature_2m);
          const feelsLike = Math.round(cur.apparent_temperature);
          const humidity = Math.round(cur.relative_humidity_2m);
          const { label, icon, isRaining } = describeWeatherCode(cur.weather_code);
          const rainingNow = isRaining || cur.precipitation > 0;

          const summary = `${temp}°C (feels like ${feelsLike}°C), ${humidity}% humidity, ${label}${
            rainingNow ? ' (rain expected)' : ''
          }`;

          resolve({
            temp,
            feelsLike,
            humidity,
            label,
            icon,
            isRaining: rainingNow,
            summary,
          });
        } catch {
          resolve(null);
        }
      },
      () => resolve(null), // User denied location permission -> fail silently
      { timeout: 8000 }
    );
  });
}