"use client";

import { useActionState, useState } from "react";

import {
  saveTimelapse,
  startTimelapseUpload,
  type TimelapseState,
} from "@/app/admin/timelapses/actions";
import { Button } from "@/components/admin/ui/button";
import { FieldHint, Label, NativeSelect } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";
import { createClient } from "@/lib/supabase/browser";

const initial: TimelapseState = { ok: false, message: "" };

type Option = { id: string; label: string };

/**
 * Sube el video directo a Storage con una URL firmada (no pasa por el límite de Server Actions) y después
 * lo liga al producto. Se puede montar en la cola de impresión pasando `printJobId` y `orderId`.
 */
export function TimelapseUpload({
  products,
  printJobs = [],
  defaultProductId = "",
  defaultPrintJobId = "",
  defaultOrderId = "",
}: {
  products: Option[];
  printJobs?: (Option & { orderId: string | null })[];
  defaultProductId?: string;
  defaultPrintJobId?: string;
  defaultOrderId?: string;
}) {
  const [productId, setProductId] = useState(defaultProductId);
  const [printJobId, setPrintJobId] = useState(defaultPrintJobId);
  const [path, setPath] = useState("");
  const [upload, setUpload] = useState<{ busy: boolean; message: string }>({
    busy: false,
    message: "",
  });
  const [state, action, pending] = useActionState(saveTimelapse, initial);
  const orderId = printJobs.find((job) => job.id === printJobId)?.orderId ?? defaultOrderId;

  async function onFile(file: File | undefined) {
    setPath("");
    if (!file) return;
    if (!productId) {
      setUpload({ busy: false, message: "Elige primero el producto." });
      return;
    }
    setUpload({ busy: true, message: "Subiendo video." });
    const ticket = await startTimelapseUpload({ productId, type: file.type, size: file.size });
    if (!ticket.ok) {
      setUpload({ busy: false, message: ticket.message });
      return;
    }
    const { error } = await createClient()
      .storage.from("store-media")
      .uploadToSignedUrl(ticket.path, ticket.token, file, {
        contentType: file.type,
      });
    if (error) {
      setUpload({
        busy: false,
        message: `No se subió el video: ${error.message}. Intenta de nuevo.`,
      });
      return;
    }
    setPath(ticket.path);
    setUpload({ busy: false, message: "Video subido. Escribe la descripción y guarda." });
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <Label>
        Producto
        <NativeSelect
          name="productId"
          value={productId}
          onChange={(event) => setProductId(event.target.value)}
          required
        >
          <option value="">Elige un producto</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.label}
            </option>
          ))}
        </NativeSelect>
      </Label>
      {printJobs.length > 0 ? (
        <Label>
          Impresión de la cola (opcional)
          <NativeSelect
            name="printJobId"
            value={printJobId}
            onChange={(event) => setPrintJobId(event.target.value)}
          >
            <option value="">Sin ligar</option>
            {printJobs.map((job) => (
              <option key={job.id} value={job.id}>
                {job.label}
              </option>
            ))}
          </NativeSelect>
          <FieldHint>
            Si la impresión es de un pedido, el video también queda ligado a ese pedido.
          </FieldHint>
        </Label>
      ) : (
        <input type="hidden" name="printJobId" value={printJobId} />
      )}
      <input type="hidden" name="orderId" value={orderId ?? ""} />
      <Label>
        Video (MP4, WEBM o MOV, hasta 50 MB)
        <Input
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          disabled={upload.busy}
          onChange={(event) => onFile(event.target.files?.[0])}
        />
      </Label>
      {upload.message ? (
        <p role="status" className="text-xs text-muted-foreground">
          {upload.message}
        </p>
      ) : null}
      <input type="hidden" name="path" value={path} />
      <Label>
        Descripción del video
        <Input name="alt" placeholder="Llavero con nombre imprimiéndose capa por capa" required />
      </Label>
      <Button type="submit" disabled={!path || pending} className="w-fit">
        {pending ? "Guardando time-lapse" : "Guardar time-lapse"}
      </Button>
      {state.message ? (
        <p role="status" className={`text-xs ${state.ok ? "text-[#1E5E36]" : "text-destructive"}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
