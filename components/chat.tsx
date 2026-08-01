"use client";

import { useState } from "react";
import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  isTextUIPart,
  isToolUIPart,
  getToolName,
  type UIMessage,
  type UIMessagePart,
  type UIDataTypes,
  type UITools,
} from "ai";

function ToolActivity({ part }: { part: UIMessagePart<UIDataTypes, UITools> }) {
  if (!isToolUIPart(part)) return null;
  const name = getToolName(part);
  const state = part.state;
  const running = state === "input-streaming" || state === "input-available";

  return (
    <div
      data-testid="tool-activity"
      className="my-1 rounded-md border border-amber-300/60 bg-amber-50 px-2 py-1 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
    >
      <span className="font-semibold">
        {running ? "Running" : state === "output-error" ? "Failed" : "Ran"} {name}
      </span>
      {part.input != null && (
        <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-words text-[11px] opacity-80">
          {JSON.stringify(part.input, null, 2)}
        </pre>
      )}
      {state === "output-error" && part.errorText && (
        <div className="mt-1 text-red-600 dark:text-red-400">{part.errorText}</div>
      )}
      {state === "output-available" && part.output != null && (
        <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words text-[11px] opacity-80">
          {JSON.stringify(part.output, null, 2)}
        </pre>
      )}
    </div>
  );
}

function Message({ message }: { message: UIMessage }) {
  const isUser = message.role === "user";
  return (
    <div
      data-testid={`message-${message.role}`}
      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
          isUser
            ? "bg-blue-600 text-white"
            : "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
        }`}
      >
        {message.parts.map((part, i) => {
          if (isTextUIPart(part)) {
            return (
              <p key={i} className="whitespace-pre-wrap break-words">
                {part.text}
              </p>
            );
          }
          if (isToolUIPart(part)) {
            return <ToolActivity key={i} part={part} />;
          }
          return null;
        })}
      </div>
    </div>
  );
}

export default function Chat() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, stop, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
  });

  const busy = status === "submitted" || status === "streaming";

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    sendMessage({ text });
    setInput("");
  }

  if (!open) {
    return (
      <button
        type="button"
        data-testid="chat-launcher"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-2xl text-white shadow-lg transition-transform hover:scale-105"
        aria-label="Open deal chat"
      >
        &#128172;
      </button>
    );
  }

  return (
    <div
      data-testid="chat-panel"
      className="fixed bottom-5 right-5 z-50 flex h-[32rem] w-[22rem] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
    >
      <header className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-700">
        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          Deal Hunter chat
        </span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          aria-label="Close chat"
        >
          &#10005;
        </button>
      </header>

      <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
        {messages.length === 0 && (
          <p className="mt-6 text-center text-sm text-zinc-500">
            Ask about deals, e.g. &ldquo;find me a cheap office chair&rdquo;.
          </p>
        )}
        {messages.map((m) => (
          <Message key={m.id} message={m} />
        ))}
        {busy && (
          <div data-testid="chat-status" className="px-1 text-xs text-zinc-500">
            {status === "submitted" ? "Thinking…" : "Replying…"}
          </div>
        )}
        {error && (
          <div
            data-testid="chat-error"
            className="rounded-md bg-red-50 px-2 py-1 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300"
          >
            {error.message}
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-zinc-200 p-3 dark:border-zinc-700"
      >
        <input
          data-testid="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about deals…"
          className="flex-1 rounded-full border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
        />
        {busy ? (
          <button
            type="button"
            onClick={() => stop()}
            className="rounded-full bg-zinc-200 px-4 py-2 text-sm font-medium text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100"
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            data-testid="chat-send"
            disabled={!input.trim()}
            className="rounded-full bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            Send
          </button>
        )}
      </form>
    </div>
  );
}
