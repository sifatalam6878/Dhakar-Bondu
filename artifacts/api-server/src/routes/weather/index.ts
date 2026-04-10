import { Router, type IRouter } from "express";
import { logger } from "../../lib/logger";

const router: IRouter = Router();

const DHAKA_LAT = 23.8103;
const DHAKA_LON = 90.4125;

let weatherCache: { data: unknown; timestamp: number } | null = null;
const CACHE_TTL_MS = 10 * 60 * 1000;

const WMO_CODES: Record<number, { description: string; icon: string }> = {
  0: { description: "Clear sky", icon: "01d" },
  1: { description: "Mainly clear", icon: "02d" },
  2: { description: "Partly cloudy", icon: "02d" },
  3: { description: "Overcast", icon: "04d" },
  45: { description: "Foggy", icon: "50d" },
  48: { description: "Icy fog", icon: "50d" },
  51: { description: "Light drizzle", icon: "09d" },
  53: { description: "Moderate drizzle", icon: "09d" },
  55: { description: "Heavy drizzle", icon: "09d" },
  61: { description: "Slight rain", icon: "10d" },
  63: { description: "Moderate rain", icon: "10d" },
  65: { description: "Heavy rain", icon: "10d" },
  71: { description: "Slight snowfall", icon: "13d" },
  73: { description: "Moderate snowfall", icon: "13d" },
  75: { description: "Heavy snowfall", icon: "13d" },
  77: { description: "Snow grains", icon: "13d" },
  80: { description: "Slight showers", icon: "09d" },
  81: { description: "Moderate showers", icon: "09d" },
  82: { description: "Violent showers", icon: "09d" },
  85: { description: "Slight snow showers", icon: "13d" },
  86: { description: "Heavy snow showers", icon: "13d" },
  95: { description: "Thunderstorm", icon: "11d" },
  96: { description: "Thunderstorm with hail", icon: "11d" },
  99: { description: "Thunderstorm with heavy hail", icon: "11d" },
};

function aqiCategory(aqi: number): { category: string; maskRecommended: boolean } {
  if (aqi <= 50) return { category: "Good", maskRecommended: false };
  if (aqi <= 100) return { category: "Moderate", maskRecommended: false };
  if (aqi <= 150) return { category: "Unhealthy for Sensitive Groups", maskRecommended: true };
  if (aqi <= 200) return { category: "Unhealthy", maskRecommended: true };
  if (aqi <= 300) return { category: "Very Unhealthy", maskRecommended: true };
  return { category: "Hazardous", maskRecommended: true };
}

export async function fetchWeatherData() {
  if (weatherCache && Date.now() - weatherCache.timestamp < CACHE_TTL_MS) {
    return weatherCache.data;
  }

  try {
    const [weatherRes, aqiRes] = await Promise.all([
      fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${DHAKA_LAT}&longitude=${DHAKA_LON}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,wind_direction_10m,weather_code,precipitation,uv_index&timezone=Asia/Dhaka`
      ),
      fetch(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${DHAKA_LAT}&longitude=${DHAKA_LON}&current=us_aqi,pm10,pm2_5&timezone=Asia/Dhaka`
      ),
    ]);

    let temperature = 32;
    let feelsLike = 36;
    let humidity = 75;
    let windSpeed = 3.5;
    let windDirection: number | null = null;
    let precipitation: number | null = 0;
    let uvIndex: number | null = null;
    let description = "Partly cloudy";
    let icon = "02d";
    let rainWarning = false;

    if (weatherRes.ok) {
      const wData = await weatherRes.json() as {
        current: {
          temperature_2m: number;
          apparent_temperature: number;
          relative_humidity_2m: number;
          wind_speed_10m: number;
          wind_direction_10m: number;
          weather_code: number;
          precipitation: number;
          uv_index: number;
        };
      };
      const c = wData.current;
      temperature = Math.round(c.temperature_2m);
      feelsLike = Math.round(c.apparent_temperature);
      humidity = c.relative_humidity_2m;
      windSpeed = c.wind_speed_10m;
      windDirection = c.wind_direction_10m;
      precipitation = c.precipitation;
      uvIndex = c.uv_index;
      const wmo = WMO_CODES[c.weather_code] ?? { description: "Partly cloudy", icon: "02d" };
      description = wmo.description;
      icon = wmo.icon;
      rainWarning = c.precipitation > 0 || [51,53,55,61,63,65,80,81,82,95,96,99].includes(c.weather_code);
    }

    let aqi: number | null = null;
    let aqiCat: string | null = null;
    let maskRecommended = false;

    if (aqiRes.ok) {
      const aqiData = await aqiRes.json() as {
        current: { us_aqi: number; pm10: number; pm2_5: number };
      };
      aqi = Math.round(aqiData.current.us_aqi);
      const cat = aqiCategory(aqi);
      aqiCat = cat.category;
      maskRecommended = cat.maskRecommended;
    }

    const heatIndex = feelsLike > temperature + 2 ? feelsLike : null;

    const data = {
      temperature,
      feelsLike,
      humidity,
      description,
      icon,
      windSpeed,
      windDirection,
      precipitation,
      uvIndex,
      aqi,
      aqiCategory: aqiCat,
      heatIndex,
      rainWarning,
      maskRecommended,
      city: "Dhaka",
    };

    weatherCache = { data, timestamp: Date.now() };
    return data;
  } catch (err) {
    logger.error({ err }, "Failed to fetch weather from Open-Meteo");
    return {
      temperature: 32,
      feelsLike: 36,
      humidity: 75,
      description: "Partly cloudy",
      icon: "02d",
      windSpeed: 3.5,
      windDirection: null,
      precipitation: null,
      uvIndex: null,
      aqi: null,
      aqiCategory: null,
      heatIndex: null,
      rainWarning: false,
      maskRecommended: false,
      city: "Dhaka",
    };
  }
}

router.get("/current", async (_req, res): Promise<void> => {
  const data = await fetchWeatherData();
  res.json(data);
});

export default router;
