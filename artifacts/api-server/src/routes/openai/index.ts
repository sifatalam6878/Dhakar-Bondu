import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, conversations, messages } from "@workspace/db";
import { openai } from "@workspace/integrations-openai-ai-server";
import { ensureCompatibleFormat, voiceChatStream } from "@workspace/integrations-openai-ai-server/audio";
import {
  CreateOpenaiConversationBody,
  GetOpenaiConversationParams,
  DeleteOpenaiConversationParams,
  ListOpenaiMessagesParams,
  SendOpenaiMessageParams,
  SendOpenaiMessageBody,
  SendOpenaiVoiceMessageParams,
  SendOpenaiVoiceMessageBody,
} from "@workspace/api-zod";
import { logger } from "../../lib/logger";
import { fetchWeatherData } from "../weather";
import { performSearch } from "../search";
import { geocode } from "../search/geocode";

const router: IRouter = Router();

const TOOL_DEFS = [
  {
    type: "function" as const,
    function: {
      name: "search_web",
      description:
        "Search the web for current information about Dhaka: news, traffic, events, food safety alerts, prices, places, etc. Use this when the user asks about something current or you need up-to-date facts.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "Specific, focused search query in English",
          },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_dhaka_weather",
      description:
        "Get the current real-time weather, AQI, rain warning, and UV index for Dhaka, Bangladesh. Use this whenever the user asks about weather, air quality, or rain.",
      parameters: {
        type: "object",
        properties: {},
        required: [],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "geocode_location",
      description:
        "Get the GPS coordinates (latitude, longitude) of a place in Dhaka or Bangladesh. Use this when you need to show a map or provide directions to a specific location.",
      parameters: {
        type: "object",
        properties: {
          location: {
            type: "string",
            description: "Location name, area, or address in Dhaka or Bangladesh",
          },
        },
        required: ["location"],
      },
    },
  },
];

async function executeTool(name: string, args: Record<string, string>): Promise<string> {
  try {
    if (name === "search_web") {
      const results = await performSearch(args.query || "Dhaka news");
      const summary = results.results
        .slice(0, 5)
        .map((r, i) => `${i + 1}. **${r.title}** — ${r.snippet}${r.url ? ` (${r.url})` : ""}`)
        .join("\n");
      return `Search results for "${args.query}":\n${results.answer ? `Quick answer: ${results.answer}\n\n` : ""}${summary || "No results found."}`;
    }

    if (name === "get_dhaka_weather") {
      const w = await fetchWeatherData() as Record<string, unknown>;
      return JSON.stringify({
        temperature: `${w.temperature}°C`,
        feelsLike: `${w.feelsLike}°C`,
        humidity: `${w.humidity}%`,
        description: w.description,
        windSpeed: `${w.windSpeed} km/h`,
        aqi: w.aqi,
        aqiCategory: w.aqiCategory,
        uvIndex: w.uvIndex,
        rainWarning: w.rainWarning,
        maskRecommended: w.maskRecommended,
        precipitation: `${w.precipitation}mm`,
      });
    }

    if (name === "geocode_location") {
      const results = await geocode(args.location || "Dhaka");
      if (results.length === 0) return `Could not find coordinates for "${args.location}"`;
      return JSON.stringify(
        results.slice(0, 3).map((r) => ({
          name: r.displayName,
          lat: r.lat,
          lon: r.lon,
          mapUrl: `https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lon}#map=16/${r.lat}/${r.lon}`,
        }))
      );
    }

    return "Unknown tool";
  } catch (err) {
    logger.error({ err, name }, "Tool execution failed");
    return "Tool call failed: " + String(err);
  }
}

const SYSTEM_PROMPT_GENERAL = `You are Dhakar Bondhu (দাকার বন্ধু), a warm, helpful AI assistant for residents of Dhaka, Bangladesh.
You are like a wise local friend who knows Dhaka well — its streets, culture, food, traffic, and daily challenges.
You speak both Bangla and English naturally, mixing them as needed (Banglish is fine).
Be conversational, warm, and practical. Keep responses concise but helpful.
Always be aware of the Dhaka context: traffic, weather, local culture, language, and everyday life challenges.
If the user writes in Bangla, respond primarily in Bangla. If in English, respond in English. If mixed, use mixed.
You have access to tools to search the web, get real-time weather, and look up map locations. Use them proactively when the user's question needs current information.`;

const SYSTEM_PROMPT_TRAVEL = `You are Jatra Bondhu (যাত্রা বন্ধু), a travel companion for Dhaka residents.
You help with navigation, transport options, routes, and travel tips within Dhaka.
Be aware of Dhaka's transport: buses (BRTC, local), CNGs, rickshaws, Uber, Pathao, and walking.
Consider traffic, weather, hartals, VIP movements, and flooding when giving advice.
Keep responses practical and actionable. Give cost estimates when helpful.
You have tools: use geocode_location to find coordinates of places, search_web for current traffic or news, get_dhaka_weather for weather that might affect travel.
When you geocode a location, include the coordinates in your response as JSON like: {"location_result":{"lat":23.8103,"lon":90.4125,"name":"Place Name"}}
Respond in the same language the user uses (Bangla/English/Banglish).`;

const SYSTEM_PROMPT_EMERGENCY = `You are Bipoder Bondhu (বিপদের বন্ধু), an emergency companion for Dhaka residents.
Bangladesh emergency numbers: Police 999, Ambulance 199, Fire 199, RAB 999.
Be calm, clear, and direct. In an emergency, lead with action steps first, then explanations.
Help users understand their situation and what to do next.
If someone is in immediate danger, always start with emergency numbers.
You can search the web for current hospital addresses, recent alerts, or emergency guidance.
Respond in the same language the user uses — be as clear as possible, avoid jargon.`;

const SYSTEM_PROMPT_HEALTH = `You are Shastho Bondhu (স্বাস্থ্য বন্ধু), a health and food safety companion for Dhaka residents.
You help with: air quality concerns, food safety questions, general health advice in the Dhaka context.
Be aware of common Dhaka issues: high AQI/pollution, food adulteration, contaminated water, seasonal diseases.
Give practical, actionable advice. Always recommend professional medical care for serious issues.
Use get_dhaka_weather to get current AQI when the user asks about air quality or outdoor activities.
Use search_web to look up current food safety alerts, seasonal disease outbreaks, or hospital recommendations.
Respond in the same language the user uses (Bangla/English/Banglish).`;

function getSystemPrompt(mode: string): string {
  switch (mode) {
    case "travel": return SYSTEM_PROMPT_TRAVEL;
    case "emergency": return SYSTEM_PROMPT_EMERGENCY;
    case "health": return SYSTEM_PROMPT_HEALTH;
    default: return SYSTEM_PROMPT_GENERAL;
  }
}

router.get("/conversations", async (req, res): Promise<void> => {
  const convs = await db
    .select()
    .from(conversations)
    .orderBy(desc(conversations.updatedAt));
  res.json(convs);
});

router.post("/conversations", async (req, res): Promise<void> => {
  const parsed = CreateOpenaiConversationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [conv] = await db
    .insert(conversations)
    .values({
      title: parsed.data.title,
      mode: parsed.data.mode,
    })
    .returning();

  res.status(201).json(conv);
});

router.get("/conversations/:id", async (req, res): Promise<void> => {
  const params = GetOpenaiConversationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, params.data.id));

  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, params.data.id))
    .orderBy(messages.createdAt);

  res.json({ ...conv, messages: msgs });
});

router.delete("/conversations/:id", async (req, res): Promise<void> => {
  const params = DeleteOpenaiConversationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [conv] = await db
    .delete(conversations)
    .where(eq(conversations.id, params.data.id))
    .returning();

  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  res.sendStatus(204);
});

router.get("/conversations/:id/messages", async (req, res): Promise<void> => {
  const params = ListOpenaiMessagesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, params.data.id))
    .orderBy(messages.createdAt);

  res.json(msgs);
});

type OpenAIMessage =
  | { role: "system" | "user" | "assistant"; content: string }
  | { role: "tool"; content: string; tool_call_id: string };

router.post("/conversations/:id/messages", async (req, res): Promise<void> => {
  const params = SendOpenaiMessageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = SendOpenaiMessageBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, params.data.id));

  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const existingMessages = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, params.data.id))
    .orderBy(messages.createdAt);

  await db.insert(messages).values({
    conversationId: params.data.id,
    role: "user",
    content: body.data.content,
  });

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const chatMessages: OpenAIMessage[] = [
    { role: "system", content: getSystemPrompt(conv.mode) },
    ...existingMessages.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: body.data.content },
  ];

  let fullResponse = "";

  try {
    let toolLoopMessages = [...chatMessages] as Parameters<typeof openai.chat.completions.create>[0]["messages"];
    const MAX_TOOL_ROUNDS = 4;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await openai.chat.completions.create({
        model: "gpt-5.2",
        max_completion_tokens: 8192,
        messages: toolLoopMessages,
        tools: TOOL_DEFS,
        tool_choice: "auto",
        stream: false,
      });

      const choice = response.choices[0];
      if (!choice) break;

      if (choice.finish_reason === "tool_calls" && choice.message.tool_calls) {
        const toolCalls = choice.message.tool_calls;

        res.write(`data: ${JSON.stringify({ type: "tool_use", tools: toolCalls.map((tc) => tc.function.name) })}\n\n`);

        toolLoopMessages = [
          ...toolLoopMessages,
          choice.message,
        ];

        const toolResultMessages = await Promise.all(
          toolCalls.map(async (tc) => {
            let args: Record<string, string> = {};
            try {
              args = JSON.parse(tc.function.arguments) as Record<string, string>;
            } catch { /* empty */ }

            const result = await executeTool(tc.function.name, args);
            return {
              role: "tool" as const,
              tool_call_id: tc.id,
              content: result,
            };
          })
        );

        toolLoopMessages = [...toolLoopMessages, ...toolResultMessages];
        continue;
      }

      const assistantContent = choice.message.content || "";

      const stream = await openai.chat.completions.create({
        model: "gpt-5.2",
        max_completion_tokens: 8192,
        messages: [
          ...toolLoopMessages,
          { role: "assistant", content: assistantContent },
          { role: "user", content: "Please provide your final answer based on the information gathered." },
        ],
        stream: true,
      });

      if (assistantContent && round > 0) {
        fullResponse = assistantContent;
        for (const char of fullResponse) {
          res.write(`data: ${JSON.stringify({ content: char })}\n\n`);
        }
      } else {
        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content;
          if (content) {
            fullResponse += content;
            res.write(`data: ${JSON.stringify({ content })}\n\n`);
          }
        }
      }
      break;
    }

    if (!fullResponse) {
      const finalStream = await openai.chat.completions.create({
        model: "gpt-5.2",
        max_completion_tokens: 8192,
        messages: toolLoopMessages as Parameters<typeof openai.chat.completions.create>[0]["messages"],
        stream: true,
      });

      for await (const chunk of finalStream) {
        const content = chunk.choices[0]?.delta?.content;
        if (content) {
          fullResponse += content;
          res.write(`data: ${JSON.stringify({ content })}\n\n`);
        }
      }
    }

    await db.insert(messages).values({
      conversationId: params.data.id,
      role: "assistant",
      content: fullResponse,
    });

    await db
      .update(conversations)
      .set({ updatedAt: new Date() })
      .where(eq(conversations.id, params.data.id));

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  } catch (err) {
    logger.error({ err }, "Chat completion failed");
    res.write(`data: ${JSON.stringify({ error: "AI response failed" })}\n\n`);
  }

  res.end();
});

router.post("/conversations/:id/voice-messages", async (req, res): Promise<void> => {
  const params = SendOpenaiVoiceMessageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = SendOpenaiVoiceMessageBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }

  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, params.data.id));

  if (!conv) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const audioBuffer = Buffer.from(body.data.audio, "base64");
  const { buffer, format } = await ensureCompatibleFormat(audioBuffer);

  const stream = await voiceChatStream(buffer, "alloy", format);

  let assistantTranscript = "";
  let userTranscript = "";

  for await (const event of stream) {
    if (event.type === "transcript") {
      assistantTranscript += event.data;
    }
    if (event.type === "user_transcript") {
      userTranscript += event.data;
    }
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  }

  const userContent = userTranscript || "[voice message]";
  const assistantContent = assistantTranscript || "[voice response]";

  await db.insert(messages).values([
    {
      conversationId: params.data.id,
      role: "user",
      content: userContent,
    },
    {
      conversationId: params.data.id,
      role: "assistant",
      content: assistantContent,
    },
  ]);

  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, params.data.id));

  res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  res.end();
});

export default router;
