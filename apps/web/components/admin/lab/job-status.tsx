"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { cancelJobAction, retryAnalysisAction } from "@/app/admin/lab/[id]/actions";
import { Badge } from "@/components/admin/ui/badge";
import { Button } from "@/components/admin/ui/button";
import { explainJobError } from "@/lib/lab/job-errors";
import { createClient } from "@/lib/supabase/browser";

export type JobRow = {
  id: string;
  type: string;
  status: "queued" | "running" | "done" | "failed" | "canceled";
  progress: number | null;
  message: string | null;
  error: string | null;
  created_at: string;
  model_version_id: string | null;
};

const typeLabels: Record<string, string> = {
  analyze_mesh: "Análisis de malla",
  generate_parametric: "Generación paramétrica",
  apply_edit: "Aplicar edición",
  slice: "Rebanado",
  render: "Render",
  image_to_3d: "Imagen a 3D",
  order_finalize: "Preparar pedido",
};

const statusLabels: Record<JobRow["status"], string> = {
  queued: "En cola",
  running: "Trabajando",
  done: "Listo",
  failed: "Falló",
  canceled: "Cancelado",
};

export function JobStatus({ modelId, versionId, initialJobs }: { modelId: string; versionId: string; initialJobs: JobRow[] }) {
  const router = useRouter();
  const [jobs, setJobs] = useState(initialJobs);
  const [seenInitial, setSeenInitial] = useState(initialJobs);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const lastRefresh = useRef(0);

  if (seenInitial !== initialJobs) {
    setSeenInitial(initialJobs);
    setJobs(initialJobs);
  }

  useEffect(() => {
    const supabase = createClient();
    const refresh = () => {
      if (Date.now() - lastRefresh.current < 800) return;
      lastRefresh.current = Date.now();
      router.refresh();
    };
    const channel = supabase
      .channel(`lab-model-${modelId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "jobs", filter: `model_id=eq.${modelId}` }, (payload) => {
        const row = payload.new as JobRow | undefined;
        if (!row?.id) return;
        setJobs((current) => {
          const rest = current.filter((job) => job.id !== row.id);
          return [row, ...rest].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8);
        });
        if (row.status === "done" || row.status === "failed") refresh();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "model_drafts", filter: `model_id=eq.${modelId}` }, refresh)
      .subscribe();
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => {
      clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [modelId, router]);

  const active = jobs.filter((job) => job.status === "queued" || job.status === "running");
  const stuck = active.some((job) => job.status === "queued" && now - new Date(job.created_at).getTime() > 60_000);
  const latestAnalysis = jobs.find((job) => job.model_version_id === versionId && (job.type === "analyze_mesh" || job.type === "generate_parametric"));

  if (jobs.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No hay trabajos para este modelo.{" "}
        <Button
          type="button"
          variant="link"
          className="h-auto p-0"
          disabled={pending}
          onClick={() => startTransition(async () => setNotice((await retryAnalysisAction({ modelId, versionId })).message))}
        >
          Analizar esta versión
        </Button>
        {notice ? <span className="ml-2">{notice}</span> : null}
      </p>
    );
  }

  return (
    <div className="space-y-2" aria-live="polite">
      {stuck ? (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
          Hay trabajos en cola desde hace más de un minuto. Revisa que el worker esté corriendo: <code>docker compose up worker</code>.
        </p>
      ) : null}
      <ul className="divide-y rounded-md border text-sm">
        {jobs.slice(0, 6).map((job) => (
          <li key={job.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <span className="font-medium">{typeLabels[job.type] ?? job.type}</span>
            <Badge variant={job.status === "done" ? "success" : job.status === "failed" ? "destructive" : job.status === "canceled" ? "outline" : "warning"}>
              {statusLabels[job.status]}
              {job.status === "running" && job.progress ? ` · ${Math.round(job.progress)}%` : ""}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {new Date(job.created_at).toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit" })}
            </span>
            {job.status === "queued" ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="ml-auto h-7"
                disabled={pending}
                onClick={() => startTransition(async () => setNotice((await cancelJobAction({ modelId, jobId: job.id })).message))}
              >
                Cancelar
              </Button>
            ) : null}
            {job.status === "running" && job.message ? <span className="w-full text-xs text-muted-foreground">{job.message}</span> : null}
            {job.status === "failed" ? <span className="w-full text-xs text-destructive">{explainJobError(job.error)}</span> : null}
          </li>
        ))}
      </ul>
      {latestAnalysis?.status === "failed" ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => startTransition(async () => setNotice((await retryAnalysisAction({ modelId, versionId })).message))}
        >
          Reintentar análisis
        </Button>
      ) : null}
      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
    </div>
  );
}
