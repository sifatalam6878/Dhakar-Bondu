import { Router, type IRouter } from "express";
import { logger } from "../../lib/logger";

const router: IRouter = Router();

interface SearchResult {
  title: string;
  snippet: string;
  url?: string | null;
  source: string;
}

async function parseDDGResponse(query: string): Promise<{ answer: string | null; results: SearchResult[] }> {
  try {
    const res = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&no_redirect=1`,
      { headers: { "User-Agent": "DhakarBondhu/1.0" } }
    );
    if (!res.ok) return { answer: null, results: [] };

    const data = await res.json() as {
      AbstractText?: string;
      AbstractURL?: string;
      AbstractSource?: string;
      Answer?: string;
      RelatedTopics?: Array<{
        Text?: string;
        FirstURL?: string;
        Name?: string;
        Topics?: Array<{ Text?: string; FirstURL?: string }>;
      }>;
    };

    const answer = data.Answer || data.AbstractText || null;
    const results: SearchResult[] = [];

    if (data.AbstractText && data.AbstractURL) {
      results.push({
        title: data.AbstractSource || "Wikipedia",
        snippet: data.AbstractText,
        url: data.AbstractURL,
        source: "DuckDuckGo",
      });
    }

    if (data.RelatedTopics) {
      for (const topic of data.RelatedTopics.slice(0, 6)) {
        if (topic.Text && topic.FirstURL) {
          results.push({
            title: topic.Name || topic.Text.slice(0, 60),
            snippet: topic.Text,
            url: topic.FirstURL,
            source: "DuckDuckGo",
          });
        }
        if (topic.Topics) {
          for (const sub of topic.Topics.slice(0, 3)) {
            if (sub.Text && sub.FirstURL) {
              results.push({
                title: sub.Text.slice(0, 60),
                snippet: sub.Text,
                url: sub.FirstURL,
                source: "DuckDuckGo",
              });
            }
          }
        }
      }
    }

    return { answer, results };
  } catch (err) {
    logger.warn({ err }, "DDG search failed");
    return { answer: null, results: [] };
  }
}

async function fetchGoogleNewsRSS(query: string): Promise<SearchResult[]> {
  try {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query + " Bangladesh Dhaka")}&hl=en-US&gl=BD&ceid=BD:en`;
    const res = await fetch(url, {
      headers: { "User-Agent": "DhakarBondhu/1.0" },
    });
    if (!res.ok) return [];

    const xml = await res.text();
    const items: SearchResult[] = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;

    while ((match = itemRegex.exec(xml)) !== null && items.length < 6) {
      const itemXml = match[1];
      const titleMatch = itemXml.match(/<title>([\s\S]*?)<\/title>/);
      const descMatch = itemXml.match(/<description>([\s\S]*?)<\/description>/);
      const linkMatch = itemXml.match(/<link>([\s\S]*?)<\/link>/);

      if (titleMatch) {
        const title = titleMatch[1].replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&lt;.*?&gt;/g, "").trim();
        const snippet = descMatch
          ? descMatch[1].replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "").trim().slice(0, 200)
          : "";
        const link = linkMatch ? linkMatch[1].trim() : null;
        items.push({
          title,
          snippet: snippet || title,
          url: link,
          source: "Google News",
        });
      }
    }

    return items;
  } catch (err) {
    logger.warn({ err }, "Google News RSS fetch failed");
    return [];
  }
}

export async function performSearch(query: string) {
  const [ddgResult, newsResults] = await Promise.all([
    parseDDGResponse(query),
    fetchGoogleNewsRSS(query),
  ]);

  const combined: SearchResult[] = [];

  if (ddgResult.answer || ddgResult.results.length > 0) {
    combined.push(...ddgResult.results);
  }

  for (const nr of newsResults) {
    const isDuplicate = combined.some((r) => r.title === nr.title);
    if (!isDuplicate) combined.push(nr);
  }

  return {
    query,
    answer: ddgResult.answer,
    results: combined.slice(0, 10),
  };
}

router.get("/", async (req, res): Promise<void> => {
  const q = typeof req.query.q === "string" ? req.query.q : "";
  if (!q.trim()) {
    res.status(400).json({ error: "Query parameter 'q' is required" });
    return;
  }

  const results = await performSearch(q);
  res.json(results);
});

export default router;
