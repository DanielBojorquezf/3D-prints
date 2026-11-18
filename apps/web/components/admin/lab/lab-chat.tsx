"use client";

import { useChat } from "@ai-sdk/react";
import { describeOperation, operationSchema } from "@impresiones/shared";
import { DefaultChatTransport, getToolName, isToolUIPart, type UIMessage } from "ai";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { acceptDraftAction, discardDraftAction } from "@/app/admin/lab/[id]/actions";
import { Button } from "@/components/admin/ui/button";
import { Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import type { LabChatMetadata } from "@/lib/ai/chat-types";

export type ChatMessage = UIMessage<LabChatMetadata>;

export type ChatDraft = { id: string; status: "pending" | "ready" | "failed" | "accepted" | "discarded"; steps: string[]; renderUrl: string | null };

type Props = {
  modelId: string;
  versionId: string;
  initialThreadId: string | null;
  initialMessages: ChatMessage[];
  /** null si el asistente puede usarse; si no, el motivo (por ejemplo, falta la llave). */
  unavailable: string | null;
  spendWarning: string | null;
  latestDraft: ChatDraft | null;
  beforeRenderUrl: string | null;
};

const toolLabels: Record<string, string> = {
  get_model_state: "Leyendo el modelo",
  list_filaments: "Revisando filamentos y existencias",
  render_preview: "Aplicando cambios y generando vista previa",
  quote: "Rebanando y cotizando",
  generate_code: "Generando código",
};

function toolLabel(name: string, input: unknown) {
  if (toolLabels[name]) return toolLabels[name];
  const parsed = operationSchema.safeParse({ op: name, ...(input && typeof input === "object" ? input : {}) });
  return parsed.success ? describeOperation(parsed.data) : name;
}

function readError(error: Error | undefined) {
  if (!error) return null;
  try {
    const parsed = JSON.parse(error.message) as { error?: string };
    return parsed.error ?? error.message;
  } catch {
    return error.message || "No se pudo contactar al asistente. Revisa tu conexión e inténtalo otra vez.";
  }
}

function ToolLine({ name, state, input, output, errorText }: { name: string; state: string; input: unknown; output: unknown; errorText?: string }) {
  const label = toolLabel(name, input);
  const result = output as { ok?: boolean; errors?: string[]; message?: string; warnings?: string[] } | undefined;
  const done = state === "output-available";
  const failed = state === "output-error" || (done && result?.ok === false);
  return (
    <li className={`rounded-md border px-2 py-1 text-xs ${failed ? "border-destructive/40 text-destructive" : "text-muted-foreground"}`}>
      <span className="font-medium">
        {label}
        {done || failed ? "" : "…"}
      </span>
      {done && !failed ? <span aria-label="hecho"> · listo</span> : null}
      {failed ? <span className="block">{errorText ?? result?.errors?.join(" ") ?? result?.message}</span> : null}
      {done && result?.warnings?.length ? <span className="block text-amber-800">{result.warnings.join(" ")}</span> : null}
    </li>
  );
}

/** La IA nunca acepta: este botón es la única forma de pasar el borrador a versión desde el chat. */
function DraftBar({ draft, beforeRenderUrl, onNotice }: { draft: ChatDraft; beforeRenderUrl: string | null; onNotice: (message: string) => void }) {
  const [summary, setSummary] = useState(draft.steps.join("; ").slice(0, 300));
  const [pending, startTransition] = useTransition();
  return (
    <div className="space-y-2 border-t bg-muted/40 p-3 text-sm">
      <p className="font-medium">
        {draft.status === "pending" ? "Aplicando cambios en un borrador…" : draft.status === "failed" ? "El borrador falló" : "Borrador listo para revisar"}
      </p>
      {draft.renderUrl || beforeRenderUrl ? (
        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          {[
            { label: "Antes", url: beforeRenderUrl },
            { label: "Después", url: draft.renderUrl },
          ].map((item) => (
            <figure key={item.label}>
              {item.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.url} alt={`${item.label} del cambio`} className="aspect-square w-full rounded border bg-[#EEF1F4] object-contain" />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center rounded border bg-[#EEF1F4]">Sin render</div>
              )}
              <figcaption className="mt-0.5">{item.label}</figcaption>
            </figure>
          ))}
        </div>
      ) : null}
      {draft.status === "ready" ? <Input value={summary} maxLength={300} onChange={(event) => setSummary(event.target.value)} aria-label="Qué cambió" /> : null}
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          disabled={pending || draft.status !== "ready"}
          onClick={() => startTransition(async () => onNotice((await acceptDraftAction({ draftId: draft.id, changeSummary: summary })).message))}
        >
          Aceptar
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await discardDraftAction({ draftId: draft.id });
              onNotice(result.ok ? "Cambio deshecho." : result.message);
            })
          }
        >
          Deshacer
        </Button>
      </div>
    </div>
  );
}

export function LabChat({ modelId, versionId, initialThreadId, initialMessages, unavailable, spendWarning, latestDraft, beforeRenderUrl }: Props) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [transport] = useState(() => new DefaultChatTransport<ChatMessage>({ api: "/api/lab/chat", body: { modelId, versionId } }));

  const { messages, sendMessage, status, error, stop, clearError } = useChat<ChatMessage>({
    messages: initialMessages,
    transport,
    onFinish: () => router.refresh(),
  });
  const threadId = messages.reduce<string | null>((current, message) => message.metadata?.threadId ?? current, initialThreadId);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  const busy = status === "submitted" || status === "streaming";
  const lastMeta = [...messages].reverse().find((message) => message.role === "assistant")?.metadata;
  const totalCost = messages.reduce((sum, message) => sum + (message.metadata?.costUsd ?? 0), 0);
  const warning = lastMeta?.spendWarning ?? spendWarning;
  const draftOpen = latestDraft && (latestDraft.status === "pending" || latestDraft.status === "ready" || latestDraft.status === "failed");

  if (unavailable) {
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">
        <p className="font-medium">El asistente no está disponible</p>
        <p className="mt-1">{unavailable}</p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[420px] flex-col rounded-lg border">
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-3 text-sm" aria-live="polite">
        {messages.length === 0 ? (
          <p className="text-muted-foreground">Pide un cambio, por ejemplo: «cámbiale el nombre a Sofía, letras en rojo y 10% más grande».</p>
        ) : null}
        {messages.map((message) => (
          <div key={message.id} className={message.role === "user" ? "ml-6 rounded-lg bg-muted px-3 py-2" : "mr-2"}>
            {message.parts.map((part, index) => {
              if (part.type === "text") return <p key={index} className="whitespace-pre-wrap">{part.text}</p>;
              if (isToolUIPart(part)) {
                return (
                  <ul key={index} className="my-1">
                    <ToolLine
                      name={getToolName(part)}
                      state={part.state}
                      input={part.input}
                      output={part.state === "output-available" ? part.output : undefined}
                      errorText={part.state === "output-error" ? part.errorText : undefined}
                    />
                  </ul>
                );
              }
              return null;
            })}
          </div>
        ))}
        {status === "submitted" ? <p className="text-xs text-muted-foreground">Pensando…</p> : null}
        {error ? (
          <div className="rounded-md border border-destructive/40 p-2 text-xs text-destructive" role="alert">
            {readError(error)}{" "}
            <Button type="button" variant="link" className="h-auto p-0 text-xs" onClick={clearError}>
              Cerrar
            </Button>
          </div>
        ) : null}
      </div>

      {draftOpen && latestDraft ? <DraftBar key={latestDraft.id} draft={latestDraft} beforeRenderUrl={beforeRenderUrl} onNotice={setNotice} /> : null}
      {notice ? <p className="border-t px-3 py-2 text-xs text-muted-foreground">{notice}</p> : null}

      <form
        className="space-y-2 border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          const text = input.trim();
          if (!text || busy) return;
          setNotice(null);
          void sendMessage({ text }, { body: { threadId } });
          setInput("");
        }}
      >
        {warning ? <p className="text-xs text-amber-800">{warning}</p> : null}
        <Textarea
          value={input}
          maxLength={2000}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="Describe el cambio que quieres"
          aria-label="Mensaje para el asistente"
          rows={2}
        />
        <div className="flex items-center gap-2">
          {busy ? (
            <Button type="button" size="sm" variant="outline" onClick={stop}>
              Detener
            </Button>
          ) : (
            <Button type="submit" size="sm" disabled={!input.trim()}>
              Enviar al asistente
            </Button>
          )}
          {totalCost > 0 ? <span className="ml-auto text-xs text-muted-foreground tabular-nums">Costo de la conversación: US${totalCost.toFixed(4)}</span> : null}
        </div>
      </form>
    </div>
  );
}
