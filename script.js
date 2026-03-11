// ============================================================
//  SKYCAST WEATHER APP — script.js
// ============================================================

// ── 1. YOUR API KEY ──────────────────────────────────────────
// IMPORTANT: Go to https://openweathermap.org/api
// Sign up for FREE → Go to "My API Keys" → Copy your key → Paste it below
const API_KEY = '3670194fee44fbb4bd2f34931dfb5762'; // ← Replace this!

const BASE_URL      = 'https://api.openweathermap.org/data/2.5';
const FORECAST_URL  = 'https://api.openweathermap.org/data/2.5/forecast';

// ── 2. STATE ─────────────────────────────────────────────────
let currentUnit    = 'C';
let searchHistory  = JSON.parse(localStorage.getItem('skycast_history') || '[]');
let localTimeTimer = null;

// ── 3. DOM ELEMENTS ──────────────────────────────────────────
const searchInput    = document.getElementById('searchInput');
const errorMsg       = document.getElementById('errorMsg');
const errorText      = document.getElementById('errorText');
const loading        = document.getElementById('loading');
const weatherContent = document.getElementById('weatherContent');
const welcomeState   = document.getElementById('welcomeState');

// ── 4. SEARCH ────────────────────────────────────────────────
function searchWeather() {
  const city = searchInput.value.trim();
  if (!city) return;
  fetchWeather(city);
}

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') searchWeather();
});

// ── 5. FETCH WEATHER ─────────────────────────────────────────
async function fetchWeather(city) {
  showLoading();

  try {
    // Current weather
    const res = await fetch(
      `${BASE_URL}/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`
    );

    if (!res.ok) {
      if (res.status === 401) throw new Error('Invalid API key. Please check your API key.');
      if (res.status === 404) throw new Error(`City "${city}" not found. Try another city.`);
      throw new Error('Failed to fetch weather data.');
    }

    const data = await res.json();

    // Forecast
    const forecastRes = await fetch(
      `${FORECAST_URL}?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`
    );
    const forecastData = await forecastRes.json();

    hideLoading();
    displayWeather(data);
    displayForecast(forecastData);
    addToHistory(city);

  } catch (err) {
    hideLoading();
    showError(err.message);
  }
}

// ── 6. DISPLAY WEATHER ───────────────────────────────────────
function displayWeather(data) {
  hideError();
  welcomeState.style.display = 'none';
  weatherContent.style.display = 'block';

  // City & Date
  document.getElementById('cityName').textContent = `${data.name}, ${data.sys.country}`;
  document.getElementById('countryDate').textContent = formatDate(new Date());

  // Temperature
  const temp      = convertTemp(data.main.temp);
  const feelsLike = convertTemp(data.main.feels_like);
  document.getElementById('tempMain').textContent    = `${temp}°${currentUnit}`;
  document.getElementById('feelsLike').textContent   = `Feels like ${feelsLike}°${currentUnit}`;
  document.getElementById('weatherDesc').textContent = data.weather[0].description;

  // Icon
  document.getElementById('weatherIconBig').textContent = getWeatherEmoji(data.weather[0].id, data.sys.sunrise, data.sys.sunset);

  // Stats
  document.getElementById('humidity').textContent  = `${data.main.humidity}%`;
  document.getElementById('windSpeed').textContent = `${Math.round(data.wind.speed * 3.6)} km/h`;
  document.getElementById('visibility').textContent = data.visibility ? `${(data.visibility / 1000).toFixed(1)} km` : 'N/A';
  document.getElementById('pressure').textContent  = `${data.main.pressure} hPa`;

  // Sun times
  document.getElementById('sunrise').textContent = formatTime(data.sys.sunrise, data.timezone);
  document.getElementById('sunset').textContent  = formatTime(data.sys.sunset, data.timezone);

  // Extra info
  document.getElementById('cloudCover').textContent = `${data.clouds.all}%`;
  document.getElementById('windDir').textContent    = degToCompass(data.wind.deg || 0);
  document.getElementById('seaLevel').textContent   = data.main.sea_level ? `${data.main.sea_level} hPa` : 'N/A';

  // Local time (live updating)
  if (localTimeTimer) clearInterval(localTimeTimer);
  updateLocalTime(data.timezone);
  localTimeTimer = setInterval(() => updateLocalTime(data.timezone), 1000);

  // Set theme
  setTheme(data.weather[0].id, data.sys.sunrise, data.sys.sunset, data.dt);
}

// ── 7. DISPLAY FORECAST ──────────────────────────────────────
function displayForecast(data) {
  const forecastRow = document.getElementById('forecastRow');
  forecastRow.innerHTML = '';

  // Get one entry per day (at 12:00)
  const days = {};
  data.list.forEach(item => {
    const date = new Date(item.dt * 1000);
    const dayKey = date.toDateString();
    const hour   = date.getHours();
    if (!days[dayKey] && hour >= 11 && hour <= 14) {
      days[dayKey] = item;
    } else if (!days[dayKey]) {
      days[dayKey] = item; // fallback
    }
  });

  const dayEntries = Object.values(days).slice(0, 5);

  dayEntries.forEach(item => {
    const date    = new Date(item.dt * 1000);
    const dayName = date.toLocaleDateString('en', { weekday: 'short' });
    const high    = convertTemp(item.main.temp_max);
    const low     = convertTemp(item.main.temp_min);
    const emoji   = getWeatherEmoji(item.weather[0].id);

    const card = document.createElement('div');
    card.className = 'forecast-card';
    card.innerHTML = `
      <div class="forecast-day">${dayName.toUpperCase()}</div>
      <span class="forecast-icon">${emoji}</span>
      <div class="forecast-temp-high">${high}°</div>
      <div class="forecast-temp-low">${low}°</div>
    `;
    forecastRow.appendChild(card);
  });
}

// ── 8. GEOLOCATION ───────────────────────────────────────────
function getLocation() {
  if (!navigator.geolocation) {
    showError('Geolocation is not supported by your browser.');
    return;
  }
  showLoading();
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const { latitude, longitude } = pos.coords;
    try {
      const res = await fetch(
        `${BASE_URL}/weather?lat=${latitude}&lon=${longitude}&appid=${API_KEY}&units=metric`
      );
      if (!res.ok) throw new Error('Failed to get weather for your location.');
      const data = await res.json();
      searchInput.value = data.name;
      fetchWeather(data.name);
    } catch (err) {
      hideLoading();
      showError(err.message);
    }
  }, () => {
    hideLoading();
    showError('Unable to get your location. Please allow location access.');
  });
}

// ── 9. UNIT TOGGLE ───────────────────────────────────────────
function setUnit(unit) {
  currentUnit = unit;
  document.getElementById('celsiusBtn').classList.toggle('active', unit === 'C');
  document.getElementById('fahrenheitBtn').classList.toggle('active', unit === 'F');
  // Re-search current city if any
  const city = searchInput.value.trim();
  if (city && weatherContent.style.display !== 'none') fetchWeather(city);
}

function convertTemp(celsius) {
  if (currentUnit === 'F') return Math.round(celsius * 9 / 5 + 32);
  return Math.round(celsius);
}

// ── 10. SEARCH HISTORY ───────────────────────────────────────
function addToHistory(city) {
  const cityCapital = city.charAt(0).toUpperCase() + city.slice(1).toLowerCase();
  searchHistory = [cityCapital, ...searchHistory.filter(c => c.toLowerCase() !== city.toLowerCase())].slice(0, 5);
  localStorage.setItem('skycast_history', JSON.stringify(searchHistory));
  renderHistory();
}

function renderHistory() {
  const container = document.getElementById('searchHistory');
  container.innerHTML = '';
  searchHistory.forEach(city => {
    const tag = document.createElement('div');
    tag.className = 'history-tag';
    tag.textContent = city;
    tag.onclick = () => { searchInput.value = city; fetchWeather(city); };
    container.appendChild(tag);
  });
}

// ── 11. THEME ────────────────────────────────────────────────
function setTheme(weatherId, sunrise, sunset, currentTime) {
  const body = document.body;
  body.className = ''; // clear

  const isNight = currentTime < sunrise || currentTime > sunset;
  if (isNight) { body.classList.add('theme-night'); return; }

  if (weatherId >= 200 && weatherId < 600) body.classList.add('theme-rainy');
  else if (weatherId >= 600 && weatherId < 700) body.classList.add('theme-snowy');
  else if (weatherId >= 700 && weatherId < 800) body.classList.add('theme-cloudy');
  else if (weatherId === 800) body.classList.add('theme-sunny');
  else body.classList.add('theme-cloudy');
}

// ── 12. HELPERS ──────────────────────────────────────────────
function getWeatherEmoji(id, sunrise, sunset) {
  if (id >= 200 && id < 300) return '⛈';
  if (id >= 300 && id < 400) return '🌦';
  if (id >= 500 && id < 600) return '🌧';
  if (id >= 600 && id < 700) return '❄️';
  if (id >= 700 && id < 800) return '🌫';
  if (id === 800) return '☀️';
  if (id === 801 || id === 802) return '⛅';
  return '☁️';
}

function degToCompass(deg) {
  const dirs = ['N','NE','E','SE','S','SW','W','NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function formatDate(date) {
  return date.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function formatTime(unix, timezone) {
  const date = new Date((unix + timezone) * 1000);
  const h = date.getUTCHours().toString().padStart(2, '0');
  const m = date.getUTCMinutes().toString().padStart(2, '0');
  return `${h}:${m}`;
}

function updateLocalTime(timezone) {
  const now  = new Date();
  const utc  = now.getTime() + now.getTimezoneOffset() * 60000;
  const local = new Date(utc + timezone * 1000);
  const h = local.getHours().toString().padStart(2, '0');
  const m = local.getMinutes().toString().padStart(2, '0');
  const s = local.getSeconds().toString().padStart(2, '0');
  const el = document.getElementById('localTime');
  if (el) el.textContent = `${h}:${m}:${s}`;
}

// ── 13. UI STATES ────────────────────────────────────────────
function showLoading() {
  hideError();
  loading.style.display = 'block';
  weatherContent.style.display = 'none';
  welcomeState.style.display   = 'none';
}
function hideLoading() { loading.style.display = 'none'; }
function showError(msg) {
  errorText.textContent    = msg;
  errorMsg.style.display   = 'flex';
  welcomeState.style.display = 'block';
  weatherContent.style.display = 'none';
}
function hideError() { errorMsg.style.display = 'none'; }

// ── 14. PARTICLES ────────────────────────────────────────────
function createParticles() {
  const container = document.getElementById('particles');
  for (let i = 0; i < 15; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const size = Math.random() * 6 + 2;
    p.style.cssText = `
      width: ${size}px;
      height: ${size}px;
      left: ${Math.random() * 100}%;
      animation-duration: ${Math.random() * 15 + 10}s;
      animation-delay: ${Math.random() * 10}s;
    `;
    container.appendChild(p);
  }
}

// ── 15. INIT ─────────────────────────────────────────────────
createParticles();
renderHistory();

// Load last searched city if any
if (searchHistory.length > 0) {
  searchInput.value = searchHistory[0];
  fetchWeather(searchHistory[0]);
}

console.log('🌤 SkyCast Weather App loaded!');
console.log('⚠️  Remember to add your OpenWeatherMap API key in script.js');
