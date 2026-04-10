import { useState, useEffect, useRef } from "react";
import { useLocation, useParams } from "wouter";
import { Menu, Mic, Send, AlertTriangle, Compass, HeartPulse, MessageSquare, Plus, Search, Wind, Droplets, Eye } from "lucide-react";

import {
  useListOpenaiConversations,
  useCreateOpenaiConversation,
  useGetOpenaiConversation,
  useListOpenaiMessages,
  useDeleteOpenaiConversation,
  useGetWeather,
  useGetEmergencyNumbers
} from "@workspace/api-client-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useChatStream, type MapLocation } from "@/hooks/use-chat-stream";
import { useVoiceStream } from "@/hooks/use-voice-stream";
import { useVoiceRecorder, useAudioPlayback } from "@workspace/integrations-openai-ai-react";
import { MapView } from "@/components/MapView";
import { toast } from "sonner";

function renderMarkdown(text: string) {
  if (!text) return null;
  const cleanText = text.replace(/\{"location_result":\{[^}]+\}\}/g, "").trim();
  const lines = cleanText.split("\n");
  return (
    <>
      {lines.map((line, li) => {
        const parts = line.split(/(\*\*.*?\*\*|\*.*?\*|`[^`]+`)/g);
        return (
          <span key={li}>
            {parts.map((part, i) => {
              if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
              if (part.startsWith("*") && part.endsWith("*")) return <em key={i}>{part.slice(1, -1)}</em>;
              if (part.startsWith("`") && part.endsWith("`")) return <code key={i} className="bg-muted px-1 rounded text-xs font-mono">{part.slice(1, -1)}</code>;
              return <span key={i}>{part}</span>;
            })}
            {li < lines.length - 1 && <br />}
          </span>
        );
      })}
    </>
  );
}

function extractMapLocation(content: string): MapLocation | null {
  const match = content.match(/\{"location_result":\{([^}]+)\}\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as { location_result: MapLocation };
    return parsed.location_result;
  } catch {
    return null;
  }
}

export default function ChatApp() {
  const [, setLocation] = useLocation();
  const params = useParams();
  const conversationId = params.id ? parseInt(params.id) : undefined;

  const [inputText, setInputText] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mapLocation, setMapLocation] = useState<MapLocation | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { data: conversations, isLoading: isLoadingConvos } = useListOpenaiConversations();
  const { data: activeConversation } = useGetOpenaiConversation(conversationId || 0, {
    query: { enabled: !!conversationId }
  });
  const { data: messages } = useListOpenaiMessages(conversationId || 0, {
    query: { enabled: !!conversationId }
  });
  const { data: weather } = useGetWeather({
    query: { refetchInterval: 300000 }
  });
  const { data: emergencyNumbers } = useGetEmergencyNumbers();

  const createConvo = useCreateOpenaiConversation();

  const { streamMessage, isStreaming: isStreamingText, toolStatus } = useChatStream(conversationId);
  const { streamVoiceMessage, isStreaming: isStreamingVoice } = useVoiceStream(conversationId);

  const { startRecording, stopRecording, isRecording } = useVoiceRecorder();
  const workletPath = import.meta.env.BASE_URL + "audio-playback-worklet.js";
  const { playAudioChunk } = useAudioPlayback(workletPath);

  const isTravelMode = activeConversation?.mode === "travel";
  const isEmergencyMode = activeConversation?.mode === "emergency";

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isStreamingText, isStreamingVoice, toolStatus]);

  useEffect(() => {
    if (!messages) return;
    for (const msg of [...messages].reverse()) {
      if (msg.role === "assistant") {
        const loc = extractMapLocation(msg.content);
        if (loc) {
          setMapLocation(loc);
          break;
        }
      }
    }
  }, [messages]);

  const handleStartConversation = async (mode: string) => {
    const res = await createConvo.mutateAsync({
      data: { title: "New Chat", mode }
    });
    setLocation(`/chat/${res.id}`);
  };

  const handleSendText = async () => {
    if (!inputText.trim()) return;
    const text = inputText;
    setInputText("");

    if (!conversationId) {
      const res = await createConvo.mutateAsync({
        data: { title: text.slice(0, 40), mode: "general" }
      });
      setLocation(`/chat/${res.id}`);
      setTimeout(() => streamMessage(text), 500);
    } else {
      const result = await streamMessage(text);
      if (result?.mapLocation) setMapLocation(result.mapLocation);
    }
  };

  const handleVoiceRelease = async () => {
    if (!isRecording) return;
    const blob = await stopRecording();
    if (!blob) return;

    const reader = new FileReader();
    reader.readAsDataURL(blob);
    reader.onloadend = async () => {
      const base64data = (reader.result as string).split(",")[1];

      let targetId = conversationId;
      if (!targetId) {
        const res = await createConvo.mutateAsync({
          data: { title: "Voice Note", mode: "general" }
        });
        targetId = res.id;
        setLocation(`/chat/${targetId}`);
      }

      if (targetId) {
        const audioChunks = await streamVoiceMessage(base64data, targetId);
        if (audioChunks?.length) {
          for (const chunk of audioChunks) playAudioChunk(chunk);
        }
      }
    };
  };

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case "travel": return <Compass className="w-5 h-5" />;
      case "emergency": return <AlertTriangle className="w-5 h-5" />;
      case "health": return <HeartPulse className="w-5 h-5" />;
      default: return <MessageSquare className="w-5 h-5" />;
    }
  };

  const getModeName = (mode: string) => {
    switch (mode) {
      case "travel": return "Jatra Bondhu";
      case "emergency": return "Bipoder Bondhu";
      case "health": return "Shastho Bondhu";
      default: return "General Chat";
    }
  };

  const getModeColor = (mode: string) => {
    switch (mode) {
      case "emergency": return "text-destructive";
      case "health": return "text-secondary";
      default: return "text-primary";
    }
  };

  const aqiColor = (aqi: number | null) => {
    if (!aqi) return "text-muted-foreground";
    if (aqi <= 50) return "text-green-600";
    if (aqi <= 100) return "text-yellow-600";
    if (aqi <= 150) return "text-orange-500";
    return "text-red-600";
  };

  return (
    <div className="flex flex-col h-[100dvh] w-full bg-background font-bengali">
      {/* Header */}
      <header className="flex-none h-14 bg-primary/10 border-b border-primary/20 flex items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="text-primary hover:bg-primary/20 rounded-full shrink-0">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[300px] p-0 flex flex-col border-r-primary/20">
              <SheetHeader className="p-4 border-b border-border bg-primary/5">
                <SheetTitle className="font-bengali text-lg text-primary text-left">
                  Dhaakar Bondhu <span className="text-sm text-muted-foreground ml-2">History</span>
                </SheetTitle>
              </SheetHeader>
              <ScrollArea className="flex-1">
                <div className="p-3 space-y-2">
                  <Button
                    variant="outline"
                    className="w-full justify-start text-primary border-primary/30 bg-primary/5 hover:bg-primary/10"
                    onClick={() => { setSheetOpen(false); setLocation("/"); }}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    New Chat
                  </Button>

                  {isLoadingConvos ? (
                    <div className="text-sm text-muted-foreground text-center p-4">Loading...</div>
                  ) : conversations?.map((conv) => (
                    <div key={conv.id} className="flex group">
                      <Button
                        variant={conv.id === conversationId ? "secondary" : "ghost"}
                        className="flex-1 justify-start truncate font-normal"
                        onClick={() => { setSheetOpen(false); setLocation(`/chat/${conv.id}`); }}
                      >
                        <span className={`mr-2 ${getModeColor(conv.mode)}`}>{getModeIcon(conv.mode)}</span>
                        <span className="truncate">{conv.title}</span>
                      </Button>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </SheetContent>
          </Sheet>

          <div className="flex flex-col">
            <span className="font-bold text-lg leading-tight text-primary">Dhakar Bondu</span>
            {conversationId && activeConversation ? (
              <span className={`text-xs font-sans flex items-center gap-1 ${getModeColor(activeConversation.mode)}`}>
                {getModeIcon(activeConversation.mode)}
                {getModeName(activeConversation.mode)}
              </span>
            ) : (
              <span className="text-xs text-muted-foreground font-sans">Dhaka AI Companion</span>
            )}
          </div>
        </div>

        {weather && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-sans">
            <span className="font-bold text-foreground text-sm">{weather.temperature}°C</span>
            {weather.aqi !== null && (
              <span className={`font-semibold ${aqiColor(weather.aqi)}`}>AQI {weather.aqi}</span>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto relative bg-background/50" ref={scrollRef}>
        {!conversationId ? (
          // Home Screen
          <div className="p-4 flex flex-col gap-5 h-full max-w-lg mx-auto pb-28">

            {/* Weather Widget - Real Data */}
            {weather && (
              <Card className="bg-gradient-to-br from-primary/10 via-accent/5 to-primary/5 border-primary/20 shadow-sm">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="flex items-end gap-2">
                        <span className="text-4xl font-bold text-foreground">{weather.temperature}°</span>
                        <span className="text-lg text-muted-foreground mb-1">C</span>
                      </div>
                      <span className="text-sm text-muted-foreground">{weather.description}</span>
                      <div className="text-xs text-muted-foreground mt-0.5">Feels like {weather.feelsLike}°C · Dhaka</div>
                    </div>
                    <div className="text-right">
                      {weather.aqi !== null && (
                        <div className={`text-lg font-bold ${aqiColor(weather.aqi)}`}>AQI {weather.aqi}</div>
                      )}
                      {weather.aqiCategory && (
                        <div className="text-xs text-muted-foreground">{weather.aqiCategory}</div>
                      )}
                      {weather.maskRecommended && (
                        <span className="text-xs text-destructive bg-destructive/10 px-2 py-0.5 rounded-full mt-1 inline-block">
                          😷 Mask needed
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-4 text-xs text-muted-foreground border-t border-primary/10 pt-2">
                    <span className="flex items-center gap-1"><Droplets className="w-3 h-3" /> {weather.humidity}%</span>
                    <span className="flex items-center gap-1"><Wind className="w-3 h-3" /> {weather.windSpeed} km/h</span>
                    {weather.rainWarning && <span className="text-blue-500 font-semibold">🌧️ Rain likely</span>}
                    {weather.uvIndex !== null && <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> UV {weather.uvIndex}</span>}
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="text-center">
              <h2 className="text-xl font-bold text-foreground mb-1">আমি কীভাবে সাহায্য করতে পারি?</h2>
              <p className="text-sm text-muted-foreground">Select a mode or just start talking.</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                className="h-24 flex flex-col gap-1.5 bg-card hover:bg-primary/5 hover:border-primary/50 transition-colors shadow-sm"
                onClick={() => handleStartConversation("travel")}
              >
                <Compass className="w-7 h-7 text-primary" />
                <span className="font-semibold text-sm">Jatra Bondhu</span>
                <span className="text-xs text-muted-foreground">যাত্রা বন্ধু · Travel</span>
              </Button>

              <Button
                variant="outline"
                className="h-24 flex flex-col gap-1.5 bg-card hover:bg-destructive/5 hover:border-destructive/50 transition-colors shadow-sm border-destructive/20"
                onClick={() => handleStartConversation("emergency")}
              >
                <AlertTriangle className="w-7 h-7 text-destructive" />
                <span className="font-semibold text-sm text-destructive">Bipoder Bondhu</span>
                <span className="text-xs text-muted-foreground">বিপদের বন্ধু · Emergency</span>
              </Button>

              <Button
                variant="outline"
                className="h-24 flex flex-col gap-1.5 bg-card hover:bg-secondary/5 hover:border-secondary/50 transition-colors shadow-sm border-secondary/20"
                onClick={() => handleStartConversation("health")}
              >
                <HeartPulse className="w-7 h-7 text-secondary" />
                <span className="font-semibold text-sm text-secondary">Shastho Bondhu</span>
                <span className="text-xs text-muted-foreground">স্বাস্থ্য বন্ধু · Health</span>
              </Button>

              <Button
                variant="outline"
                className="h-24 flex flex-col gap-1.5 bg-card hover:bg-primary/5 hover:border-primary/50 transition-colors shadow-sm"
                onClick={() => handleStartConversation("general")}
              >
                <MessageSquare className="w-7 h-7 text-primary" />
                <span className="font-semibold text-sm">General Chat</span>
                <span className="text-xs text-muted-foreground">সাধারণ · Ask anything</span>
              </Button>
            </div>
          </div>
        ) : (
          // Chat Interface
          <div className="flex flex-col gap-3 max-w-lg mx-auto pb-28">

            {/* Travel Map */}
            {isTravelMode && (
              <div className="px-4 pt-4">
                <MapView location={mapLocation} height="200px" />
                {mapLocation && (
                  <div className="text-xs text-muted-foreground mt-1 text-center flex items-center justify-center gap-1">
                    <Compass className="w-3 h-3" />
                    {mapLocation.name.split(",").slice(0, 2).join(",")}
                  </div>
                )}
              </div>
            )}

            {/* Emergency quick-dials */}
            {isEmergencyMode && emergencyNumbers && emergencyNumbers.length > 0 && (
              <div className="px-4 pt-4 space-y-2">
                <h3 className="font-bold text-destructive flex items-center gap-2 text-sm">
                  <AlertTriangle className="w-4 h-4" /> Emergency Numbers
                </h3>
                <div className="grid gap-2">
                  {emergencyNumbers.slice(0, 3).map((num) => (
                    <a key={num.number} href={`tel:${num.number}`} className="block">
                      <Card className="bg-destructive/10 border-destructive/30 hover:bg-destructive/20 transition-colors">
                        <CardContent className="p-3 flex items-center justify-between">
                          <div>
                            <div className="font-bold text-destructive">{num.name}</div>
                            <div className="text-xs text-muted-foreground">{num.category}</div>
                          </div>
                          <div className="font-mono font-bold bg-white px-3 py-1 rounded shadow-sm text-destructive text-lg">
                            {num.number}
                          </div>
                        </CardContent>
                      </Card>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Messages */}
            <div className="px-4 flex flex-col gap-3">
              {messages?.map((msg) => (
                <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${
                    msg.role === "user"
                      ? "bg-primary text-primary-foreground rounded-br-sm"
                      : "bg-card border border-border shadow-sm rounded-bl-sm"
                  }`}>
                    <div className={`text-sm leading-relaxed ${msg.role === "user" ? "text-primary-foreground" : "text-foreground font-sans"}`}>
                      {msg.role === "assistant" ? renderMarkdown(msg.content) : msg.content}
                    </div>
                  </div>
                </div>
              ))}

              {/* Tool use indicator */}
              {toolStatus && (
                <div className="flex justify-start">
                  <div className="bg-primary/5 border border-primary/20 rounded-2xl rounded-bl-sm px-4 py-2 flex items-center gap-2">
                    <Search className="w-3.5 h-3.5 text-primary animate-pulse" />
                    <span className="text-xs text-primary font-sans">{toolStatus}</span>
                  </div>
                </div>
              )}

              {/* Streaming dots */}
              {(isStreamingText || isStreamingVoice) && !toolStatus && (
                <div className="flex justify-start">
                  <div className="bg-card border border-border shadow-sm rounded-2xl rounded-bl-sm px-4 py-3 flex gap-1 items-center">
                    <div className="w-2 h-2 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                    <div className="w-2 h-2 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                    <div className="w-2 h-2 bg-primary/60 rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Input Footer */}
      <footer className="flex-none p-3 bg-background border-t border-border sticky bottom-0 z-10">
        <div className="max-w-lg mx-auto flex items-end gap-2">
          <Input
            className="flex-1 rounded-full bg-card shadow-sm focus-visible:ring-primary/50"
            placeholder={isRecording ? "🎙️ Listening..." : "Type a message..."}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void handleSendText();
              }
            }}
            disabled={isRecording || isStreamingText}
          />

          <div className="flex shrink-0">
            {inputText.trim() ? (
              <Button
                onClick={() => void handleSendText()}
                disabled={isStreamingText}
                size="icon"
                className="rounded-full bg-primary hover:bg-primary/90 shadow-sm"
              >
                <Send className="w-5 h-5 ml-0.5" />
              </Button>
            ) : (
              <Button
                size="icon"
                onPointerDown={startRecording}
                onPointerUp={() => void handleVoiceRelease()}
                onPointerLeave={() => void handleVoiceRelease()}
                className={`rounded-full shadow-sm transition-all duration-200 ${
                  isRecording
                    ? "bg-destructive hover:bg-destructive scale-110 animate-pulse"
                    : "bg-accent text-accent-foreground hover:bg-accent/90"
                }`}
              >
                <Mic className="w-5 h-5" />
              </Button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
