# Dhakar Bondhu (দাকার বন্ধু)

## Overview

"Friend of Dhaka" — a hyperlocal conversational AI assistant for everyday Dhaka residents. Mobile-first chat web app with voice input/output in Bangla and English.

## Architecture

**Frontend:** React + Vite (artifacts/dhakar-bondhu) at `/`
**Backend:** Express 5 API server (artifacts/api-server) at `/api`
**AI:** OpenAI via Replit AI Integrations (no user API key needed)
**Database:** PostgreSQL + Drizzle ORM

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **AI**: OpenAI (gpt-5.2 for chat, gpt-audio for voice) with function calling
- **Map**: Leaflet + OpenStreetMap (free, no key)
- **Font**: Noto Sans Bengali (for Bangla script)

## 4 Agent Modes

1. **Jatra Bondhu** (যাত্রা বন্ধু) — Travel companion (with interactive map)
2. **Bipoder Bondhu** (বিপদের বন্ধু) — Emergency companion
3. **Shastho Bondhu** (স্বাস্থ্য বন্ধু) — Health & food safety
4. **General Chat** — General Dhaka-aware assistant

## Key Features

- Text + voice input (STT via gpt-audio)
- Voice output (TTS via gpt-audio streaming)
- **Real-time weather** via Open-Meteo API (free, no key): temperature, AQI, humidity, UV, wind, rain warning
- **AI tool calling**: AI can search the web (DuckDuckGo + Google News RSS), get live weather, geocode locations
- **Interactive map** in travel mode: Leaflet + OpenStreetMap; AI pins locations on the map
- Emergency numbers (Bangladesh: 999, 199, etc.)
- Conversation history with mode grouping
- Bangla + English (Banglish) support
- Mobile-first design

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

## Environment Variables

- `AI_INTEGRATIONS_OPENAI_BASE_URL` — auto-set by Replit AI Integrations
- `AI_INTEGRATIONS_OPENAI_API_KEY` — auto-set by Replit AI Integrations
- `DATABASE_URL` — auto-set by Replit DB

## External APIs (all free, no key needed)

- **Open-Meteo** — real-time weather and AQI for Dhaka
- **DuckDuckGo** — instant answers and related topics
- **Google News RSS** — Dhaka/Bangladesh news
- **Nominatim** — OpenStreetMap geocoding for map locations
- **OpenStreetMap tiles** — map tile layer (via Leaflet)

## API Routes

- `GET /api/healthz` — health check
- `GET|POST /api/openai/conversations` — list/create conversations
- `GET|DELETE /api/openai/conversations/:id` — get/delete conversation with messages
- `GET|POST /api/openai/conversations/:id/messages` — list messages / send text (SSE stream)
- `POST /api/openai/conversations/:id/voice-messages` — send voice (SSE stream)
- `GET /api/weather/current` — real-time Dhaka weather + AQI (Open-Meteo)
- `GET /api/emergency/numbers` — Bangladesh emergency contact numbers
- `GET /api/search?q=` — web search (DuckDuckGo + Google News RSS)
- `GET /api/geocode?q=` — geocode location (Nominatim/OpenStreetMap)

## AI Tool Calling

The chat endpoint uses OpenAI function calling with 3 tools:
1. `search_web(query)` — searches DuckDuckGo and Google News RSS
2. `get_dhaka_weather()` — fetches live weather from Open-Meteo
3. `geocode_location(location)` — geocodes via Nominatim

In travel mode, the AI embeds `{"location_result":{"lat":...,"lon":...,"name":"..."}}` in its response to update the map.

## DB Schema

- `conversations` — id, title, mode (general/travel/emergency/health), createdAt, updatedAt
- `messages` — id, conversationId, role, content, createdAt
