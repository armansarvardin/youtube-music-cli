// AI chat: the conversation with the assistant, newest message at the bottom
// and the prompt on the last row.
import { Box, Text } from "ink";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";

import type { Hint } from "../../contexts/hints.context.tsx";
import { useViewport } from "../../contexts/viewport.context.tsx";
import { useKeyBinding } from "../../hooks/useKeyboard.ts";
import { useKeyboardBlocker } from "../../hooks/useKeyboardBlocker.tsx";
import { useNavigation } from "../../hooks/useNavigation.ts";
import { useTheme } from "../../hooks/useTheme.ts";
import { getConfigService } from "../../services/config/config.service.ts";
import { useChat } from "../../stores/chat.store.tsx";
import { VIEW } from "../../utils/constants.ts";
import { resolveKeybinding } from "../../utils/keybinding-resolver.ts";
import Notice from "../shell/Notice.tsx";
import Screen from "../shell/Screen.tsx";
import PromptInput, { getPromptRows } from "./PromptInput.tsx";
import { wrapText } from "./wrap-text.ts";

/** "  You " / "  AI  " before the first line of a message. */
const LABEL_WIDTH = 6;
const FALLBACK_VIEWPORT = { columns: 80, rows: 16 };
const PROMPT_LABEL = "Ask";

type ChatLine = {
  key: string;
  /** Speaker label on the first line of a message, blank padding after. */
  label: string;
  fromUser: boolean;
  text: string;
};

const SETUP_HINTS: readonly Hint[] = [["Enter", "Open settings"]];
const CHAT_HINTS: readonly Hint[] = [
  ["Enter", "Send"],
  ["PgUp PgDn", "Scroll"],
  ["Esc", "Back"],
];

export default function AIChatView(): ReactNode {
  const { theme } = useTheme();
  const { messages, isProcessing, error, sendMessage, isConfigured } =
    useChat();
  const { state: navState, dispatch } = useNavigation();
  const viewport = useViewport() ?? FALLBACK_VIEWPORT;
  const [input, setInput] = useState("");
  // How far the transcript is scrolled back, remembered with the message
  // count it was set for: a new message returns to the newest line.
  const [scroll, setScroll] = useState({ messageCount: 0, offset: 0 });

  const llmEnabled = getConfigService().getLLMEnabled();
  // The chat input is focused while this view is active: block global
  // shortcuts so typing (e.g. 'q', space) doesn't trigger app actions.
  // Escape still leaves via the bypass BACK handler below.
  const chatActive = llmEnabled && isConfigured;
  useKeyboardBlocker(chatActive);

  const handleSubmit = async (): Promise<void> => {
    if (!input.trim() || isProcessing) return;
    const prompt = input.trim();
    setInput("");
    await sendMessage(prompt);
  };

  const goToSettings = (): void => {
    dispatch({ category: "NAVIGATE", view: VIEW.SETTINGS });
  };

  const textWidth = Math.max(10, viewport.columns - LABEL_WIDTH);
  const lines = useMemo(() => {
    const result: ChatLine[] = [];
    messages.forEach((message, messageIndex) => {
      const fromUser = message.role === "user";
      if (messageIndex > 0) {
        result.push({
          key: `${messageIndex}-gap`,
          label: "",
          fromUser,
          text: "",
        });
      }
      wrapText(message.content, textWidth).forEach((text, lineIndex) => {
        result.push({
          key: `${messageIndex}-${lineIndex}`,
          label: lineIndex === 0 ? (fromUser ? "You" : "AI") : "",
          fromUser,
          text,
        });
      });
    });
    return result;
  }, [messages, textWidth]);

  // Heading, prompt and (when shown) the status line are not transcript rows.
  const statusRows = isProcessing || error ? 1 : 0;
  const promptRows = getPromptRows(PROMPT_LABEL, input, viewport.columns);
  const transcriptRows = Math.max(
    1,
    viewport.rows - 1 - promptRows - statusRows,
  );
  const maxOffset = Math.max(0, lines.length - transcriptRows);
  const offset =
    scroll.messageCount === messages.length
      ? Math.min(scroll.offset, maxOffset)
      : 0;
  const scrollBy = (delta: number): void => {
    setScroll({
      messageCount: messages.length,
      offset: Math.max(0, Math.min(maxOffset, offset + delta)),
    });
  };

  useKeyBinding(resolveKeybinding("SELECT"), goToSettings);
  useKeyBinding(
    resolveKeybinding("BACK"),
    () => {
      dispatch({ category: "GO_BACK" });
    },
    { bypassBlock: true },
  );
  useKeyBinding(
    chatActive ? ["pageup"] : [],
    () => scrollBy(Math.max(1, transcriptRows - 1)),
    { bypassBlock: true },
  );
  useKeyBinding(
    chatActive ? ["pagedown"] : [],
    () => scrollBy(-Math.max(1, transcriptRows - 1)),
    { bypassBlock: true },
  );

  const title =
    navState.currentView === VIEW.AI_RECOMMENDATIONS ? "AI Picks" : "AI Chat";

  if (!chatActive) {
    return (
      <Screen
        title={title}
        meta={llmEnabled ? "not set up" : "off"}
        hints={SETUP_HINTS}
      >
        <Notice kind="warning">
          {llmEnabled
            ? "The AI assistant needs an API key before it can answer."
            : "The AI assistant is turned off."}
        </Notice>
        <Notice>1. Press Enter to open Settings</Notice>
        {llmEnabled ? (
          <Notice>2. Enter your API key under AI Assistant</Notice>
        ) : (
          <>
            <Notice>2. Turn AI Assistant on</Notice>
            <Notice>
              3. Enter your API key (optional, depending on the provider)
            </Notice>
          </>
        )}
      </Screen>
    );
  }

  const end = lines.length - offset;
  const visibleLines = lines.slice(Math.max(0, end - transcriptRows), end);

  return (
    <Screen
      title={title}
      meta={
        offset > 0
          ? `${messages.length} messages · scrolled back`
          : messages.length > 0
            ? `${messages.length} messages`
            : "new chat"
      }
      hints={CHAT_HINTS}
    >
      <Box
        flexGrow={1}
        flexDirection="column"
        justifyContent="flex-end"
        overflow="hidden"
      >
        {lines.length === 0 ? (
          <Notice>
            Ask me anything about music: play something, build a playlist, find
            an artist.
          </Notice>
        ) : (
          visibleLines.map(line => (
            <Box
              key={line.key}
              height={1}
              flexShrink={0}
            >
              <Text wrap="truncate-end">
                <Text
                  bold
                  color={
                    line.fromUser ? theme.colors.accent : theme.colors.primary
                  }
                >
                  {"  "}
                  {line.label.padEnd(LABEL_WIDTH - 2)}
                </Text>
                <Text color={line.fromUser ? theme.colors.text : undefined}>
                  {line.text}
                </Text>
              </Text>
            </Box>
          ))
        )}
      </Box>
      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : isProcessing ? (
        <Notice>Thinking...</Notice>
      ) : null}
      <PromptInput
        label={PROMPT_LABEL}
        value={input}
        onChange={setInput}
        onSubmit={() => {
          void handleSubmit();
        }}
        placeholder="play music, create a playlist, ..."
        width={viewport.columns}
      />
    </Screen>
  );
}
