import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getListOpenaiMessagesQueryKey } from "@workspace/api-client-react";
import type { MapLocation } from "@/components/MapView";

export type { MapLocation };

interface ChatStreamResult {
  mapLocation?: MapLocation;
}

export function useChatStream(conversationId?: number) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [toolStatus, setToolStatus] = useState<string | null>(null);
  const [lastMapLocation, setLastMapLocation] = useState<MapLocation | null>(null);
  const queryClient = useQueryClient();

  const streamMessage = useCallback(async (content: string, language: string = 'bn'): Promise<ChatStreamResult> => {
    if (!conversationId) return {};

    setIsStreaming(true);
    setToolStatus(null);

    try {
      queryClient.setQueryData(getListOpenaiMessagesQueryKey(conversationId), (old: unknown) => {
        const msgs = (old as Array<unknown>) || [];
        return [...msgs, {
          id: Date.now(),
          conversationId,
          role: 'user',
          content,
          createdAt: new Date().toISOString()
        }];
      });

      const assistantMessageId = Date.now() + 1;
      queryClient.setQueryData(getListOpenaiMessagesQueryKey(conversationId), (old: unknown) => {
        const msgs = (old as Array<unknown>) || [];
        return [...msgs, {
          id: assistantMessageId,
          conversationId,
          role: 'assistant',
          content: '',
          createdAt: new Date().toISOString()
        }];
      });

      const response = await fetch(`/api/openai/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, language }),
      });

      if (!response.body) throw new Error("No body in response");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let fullContent = "";
      let foundMapLocation: MapLocation | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ") && line !== "data: [DONE]") {
            try {
              const data = JSON.parse(line.slice(6)) as {
                content?: string;
                done?: boolean;
                type?: string;
                tools?: string[];
                error?: string;
              };

              if (data.type === "tool_use" && data.tools) {
                const toolName = data.tools[0];
                if (toolName === "search_web") setToolStatus("Searching the web...");
                else if (toolName === "get_dhaka_weather") setToolStatus("Getting live weather...");
                else if (toolName === "geocode_location") setToolStatus("Finding location on map...");
                else setToolStatus("Thinking...");
              }

              if (data.content) {
                fullContent += data.content;
                setToolStatus(null);

                queryClient.setQueryData(getListOpenaiMessagesQueryKey(conversationId), (old: unknown) => {
                  const msgs = (old as Array<Record<string, unknown>>) || [];
                  return msgs.map((msg) =>
                    msg.id === assistantMessageId
                      ? { ...msg, content: fullContent }
                      : msg
                  );
                });

                const locationMatch = fullContent.match(/\{"location_result":\{[^}]+\}\}/);
                if (locationMatch) {
                  try {
                    const parsed = JSON.parse(locationMatch[0]) as {
                      location_result: { lat: number; lon: number; name: string };
                    };
                    foundMapLocation = parsed.location_result;
                    setLastMapLocation(foundMapLocation);
                  } catch { /* skip */ }
                }
              }

              if (data.done) {
                setToolStatus(null);
                queryClient.invalidateQueries({ queryKey: getListOpenaiMessagesQueryKey(conversationId) });
              }
            } catch (e) {
              console.error("Failed to parse SSE line", e);
            }
          }
        }
      }

      return { mapLocation: foundMapLocation };
    } catch (err) {
      console.error("Error streaming chat", err);
      return {};
    } finally {
      setIsStreaming(false);
      setToolStatus(null);
    }
  }, [conversationId, queryClient]);

  return { streamMessage, isStreaming, toolStatus, lastMapLocation, setLastMapLocation };
}
