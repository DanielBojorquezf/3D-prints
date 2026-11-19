"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { attachMeshAction } from "@/app/admin/lab/[id]/actions";
import { createModelUploadUrl } from "@/app/admin/lab/nuevo/actions";
import { Button } from "@/components/admin/ui/button";
import { FieldHint } from "@/components/admin/ui/form-controls";
import { createClient } from "@/lib/supabase/browser";

/** Sube un STL (o 3MF, STEP, OBJ). El visor lo abre al momento y el worker escribe el 3MF. */
export function AttachMeshForm({ modelId, threeMfUrl }: { modelId: string; threeMfUrl: string | null }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function onFile(file: File) {
    setBusy(true);
    setMessage("Preparando la subida.");
    try {
      const prepared = await createModelUploadUrl({ fileName: file.name, size: file.size });
      if (!prepared.ok) {
        setMessage(prepared.message);
        return;
      }
      setMessage(`Subiendo ${file.name}.`);
      const { error } = await createClient().storage.from("models").uploadToSignedUrl(prepared.path, prepared.token, file, {
        contentType: "application/octet-stream",
      });
      if (error) {
        setMessage(`No se subió el archivo: ${error.message}.`);
        return;
      }
      setMessage("Convirtiendo a 3MF.");
      const result = await attachMeshAction({ modelId, path: prepared.path });
      setMessage(result.message);
      if (result.ok && result.id) {
        router.push(`/admin/lab/${modelId}?v=${result.id}`);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-2 border-t pt-3">
      <p className="text-sm font-medium">Archivo 3D</p>
      <FieldHint>
        Sube un STL para verlo aquí y convertirlo a 3MF. También acepta 3MF, STEP y OBJ. La vista usa el archivo en cuanto termina la subida; el 3MF lo escribe el worker.
      </FieldHint>
      <label className="text-sm">
        <input
          type="file"
          accept=".stl,.3mf,.step,.stp,.obj"
          disabled={busy}
          className="text-sm"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void onFile(file);
          }}
        />
      </label>
      {threeMfUrl ? (
        <a href={threeMfUrl} className="text-sm underline" target="_blank" rel="noopener noreferrer">
          Descargar 3MF
        </a>
      ) : null}
      {message ? (
        <p role="status" className="text-sm">
          {message}
        </p>
      ) : null}
    </div>
  );
}
