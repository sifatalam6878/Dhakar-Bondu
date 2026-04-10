import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getListOpenaiMessagesQueryKey } from "@workspace/api-client-react";

export function useVoiceStream(conversationId?: number) {
  const [isStreaming, setIsStreaming] = useState(false);
  const queryClient = useQueryClient();

  const streamVoiceMessage = useCallback(async (base64Audio: string, overrideId?: number): Promise<string[] | undefined> => {
    const targetId = overrideId ?? conversationId;
    if (!targetId) return;

    setIsStreaming(true);

    try {
      const response = await fetch(`/api/openai/conversations/${targetId}/voice-messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audio: base64Audio }),
      });

      if (!response.body) throw new Error("No body in response");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const audioChunks: string[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6)) as {
                type?: string;
                data?: string;
                done?: boolean;
              };

              if (data.type === "audio" && data.data) {
                audioChunks.push(data.data);
              } else if (data.done) {
                queryClient.invalidateQueries({ queryKey: getListOpenaiMessagesQueryKey(targetId) });
              }
            } catch (e) {
              console.error("Failed to parse SSE line", e);
            }
          }
        }
      }

      return audioChunks;
    } catch (err) {
      console.error("Error streaming voice", err);
    } finally {
      setIsStreaming(false);
    }
  }, [conversationId, queryClient]);

  return { streamVoiceMessage, isStreaming };
}
