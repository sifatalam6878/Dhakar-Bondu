# 🇧🇩 Dhakar Bondhu (Friend of Dhaka Dwellers)

![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)
![Version: 1.0.0](https://img.shields.io/badge/Version-1.0.0-blue.svg)

**"Dhakar Bondhu"** is a hyperlocal, conversational AI web application built specifically for the residents of Dhaka, Bangladesh. It tackles the unique realities of the city—from unpredictable traffic and sudden waterlogging to food safety concerns and emergency response gaps. 

By accepting both text and voice input (in auto-detected Bangla and English), it connects to live data tools to provide real-time, context-aware assistance.

---

## ✨ Key Features

Dhakar Bondhu operates through an intelligent intent-detection system that routes queries to three specialized agents, plus a general fallback:

### 🚌 1. Jatra Bondhu (Travel Companion)
* *"কীভাবে যাবো?" / "How do I get to..."*
* Pulls live data from **Google Maps API**, Traffic APIs, Weather APIs, and scrapes local news (hartals, VIP movements, accidents).
* Provides the best routes, realistic ETAs, rain/waterlogging warnings, AQI advisories, and estimated transport costs (Bus, CNG, Ride-share).

### 🆘 2. Bipoder Bondhu (Emergency Companion)
* *"I need help right now." / "বিপদ"*
* Immediately displays relevant hotlines (999, 199) and maps the nearest hospitals, police stations, or fire departments.
* **Smart Situation Report:** Auto-generates structured incident reports for first responders or family, which can be read aloud via TTS.
* Guides users with step-by-step calming instructions and first aid.

### 🌿 3. Shastho Bondhu (Health & Food Companion)
* *"Is this safe to eat?" / "How is the air today?"*
* **Visual Food Analyzer:** Users can upload photos of street food stalls. The AI checks visual hygiene and cross-references recent adulteration news/social media buzz to provide a Safety Score.
* Pushes daily updates on AQI, heat indices, and localized health hazards.

### 💬 4. General Chat (Dhaka Base Mode)
* A helpful daily assistant grounded in Dhaka’s context, offering local knowledge, translation, and everyday query resolution.

---

## 🛠️ Proposed Tech Stack

* **Frontend:** Next.js (React), Tailwind CSS (Mobile-first design)
* **Backend:** Node.js / Python (FastAPI)
* **AI/LLM:** Google Gemini / OpenAI API (for intent routing and response generation)
* **Voice:** Web Speech API (STT/TTS) or Google Cloud Speech-to-Text / Text-to-Speech
* **External APIs:**
  * Google Maps Platform (Routes, Places)
  * OpenWeather API / WAQI (Weather & Air Quality)
  * Custom News/Social Scraper Service

---

## 🗺️ System Architecture

```text
User Input (Voice/Text) 
   │
   ├─ AI Intent Classifier
   │     ├─ Travel → Jatra Bondhu (Maps, Traffic, Weather APIs)
   │     ├─ Emergency → Bipoder Bondhu (Places API, Contact DB)
   │     ├─ Health/Food → Shastho Bondhu (Vision AI, AQI, News Scraper)
   │     └─ General → Base Chat (LLM)
   │
   └─ Synthesizer (Merges Data) → Text + Voice Output (Bangla/English)
