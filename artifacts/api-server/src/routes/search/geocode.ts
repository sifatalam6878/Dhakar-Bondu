import { Router, type IRouter } from "express";
import { logger } from "../../lib/logger";

const router: IRouter = Router();

export async function geocode(query: string) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query + " Dhaka Bangladesh")}&format=json&limit=5&countrycodes=bd`,
      {
        headers: {
          "User-Agent": "DhakarBondhu/1.0 (contact@dhakar-bondhu.app)",
          "Accept-Language": "en,bn",
        },
      }
    );

    if (!res.ok) return [];

    const data = await res.json() as Array<{
      display_name: string;
      lat: string;
      lon: string;
      type: string;
      class: string;
    }>;

    return data.map((item) => ({
      displayName: item.display_name,
      lat: parseFloat(item.lat),
      lon: parseFloat(item.lon),
      type: item.type || item.class,
    }));
  } catch (err) {
    logger.warn({ err }, "Nominatim geocode failed");
    return [];
  }
}

router.get("/", async (req, res): Promise<void> => {
  const q = typeof req.query.q === "string" ? req.query.q : "";
  if (!q.trim()) {
    res.status(400).json({ error: "Query parameter 'q' is required" });
    return;
  }

  const results = await geocode(q);
  res.json(results);
});

export default router;
