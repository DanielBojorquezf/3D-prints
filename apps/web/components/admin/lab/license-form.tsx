"use client";

import { licenseLabels } from "@impresiones/shared";
import { useActionState } from "react";

import { updateModelLicense, type LicenseState } from "@/app/admin/lab/actions";
import { Button } from "@/components/admin/ui/button";
import { Checkbox, FieldHint, Label, NativeSelect, Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

const initial: LicenseState = { ok: false, message: "" };

export function LicenseForm({
  model,
}: {
  model: {
    id: string;
    license: keyof typeof licenseLabels;
    licenseName: string;
    licenseUrl: string;
    attributionText: string;
    hasThirdPartyIp: boolean;
  };
}) {
  const [state, action, pending] = useActionState(updateModelLicense, initial);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={model.id} />
      <Label>
        Licencia
        <NativeSelect name="license" defaultValue={model.license}>
          {Object.entries(licenseLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </Label>
      <Label>
        Nombre de la licencia
        <Input name="licenseName" defaultValue={model.licenseName} placeholder="Licencia comercial de MakerWorld" />
      </Label>
      <Label>
        Enlace al recibo, la licencia o el permiso
        <Input name="licenseUrl" type="url" defaultValue={model.licenseUrl} placeholder="https://" />
        <FieldHint>Obligatorio para una licencia comercial comprada o para quitar la marca de terceros.</FieldHint>
      </Label>
      <Label>
        Atribución que se muestra en la tienda
        <Textarea name="attributionText" rows={2} defaultValue={model.attributionText} />
      </Label>
      <Checkbox
        name="hasThirdPartyIp"
        defaultChecked={model.hasThirdPartyIp}
        label="Usa un personaje, marca o logo de terceros"
      />
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Guardando licencia" : "Guardar licencia"}
      </Button>
      <p role="status" className={`text-sm ${state.ok ? "text-[#1E5E36]" : "text-destructive"}`}>
        {state.message}
      </p>
    </form>
  );
}
