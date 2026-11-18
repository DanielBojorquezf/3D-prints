"use client";

import { channelLabels, formatPesos, salesChannels, shippingMethodLabels, shippingMethods } from "@impresiones/shared";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { ActionForm, type FormAction } from "@/components/admin/ops/action-form";
import { Button } from "@/components/admin/ui/button";
import { Card, CardTitle, NativeSelect, Textarea } from "@/components/admin/ui/form-controls";
import { Input } from "@/components/admin/ui/input";

type VariantOption = { id: string; label: string; priceCents: number; customizable: boolean };
type Item = { key: number; variantId: string; qty: number; price: string; text: string; colorName: string };

export function ManualOrderForm({ action, variants, colors }: { action: FormAction; variants: VariantOption[]; colors: string[] }) {
  const first = variants[0];
  const [items, setItems] = useState<Item[]>([
    { key: 1, variantId: first?.id ?? "", qty: 1, price: first ? (first.priceCents / 100).toFixed(2) : "", text: "", colorName: "" },
  ]);
  const [shipping, setShipping] = useState("0");

  const update = (key: number, patch: Partial<Item>) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  const totalCents =
    items.reduce((total, item) => total + Math.round((Number(item.price) || 0) * 100) * item.qty, 0) +
    Math.round((Number(shipping) || 0) * 100);
  const payload = items.map((item) => {
    const variant = variants.find((option) => option.id === item.variantId);
    const priceCents = Math.round((Number(item.price) || 0) * 100);
    return {
      variantId: item.variantId,
      qty: item.qty,
      unitPriceCents: variant && priceCents === variant.priceCents ? null : priceCents,
      text: item.text,
      colorName: item.colorName,
    };
  });

  return (
    <ActionForm action={action} className="gap-6">
      <input type="hidden" name="items" value={JSON.stringify(payload)} />
      <Card>
        <CardTitle>Cliente y canal</CardTitle>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Canal
            <NativeSelect name="channel" defaultValue="whatsapp">
              {salesChannels
                .filter((channel) => channel !== "web")
                .map((channel) => (
                  <option key={channel} value={channel}>
                    {channelLabels[channel]}
                  </option>
                ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Nombre
            <Input name="name" required />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Correo (opcional, para avisos)
            <Input name="email" type="email" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Teléfono
            <Input name="phone" type="tel" />
          </label>
        </div>
      </Card>

      <Card>
        <CardTitle>Artículos</CardTitle>
        <ul className="mt-3 flex flex-col gap-3">
          {items.map((item) => {
            const variant = variants.find((option) => option.id === item.variantId);
            return (
              <li key={item.key} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[2fr_70px_110px_1fr_1fr_auto] sm:items-end">
                <label className="flex flex-col gap-1.5 text-xs font-medium">
                  Producto
                  <NativeSelect
                    value={item.variantId}
                    onChange={(event) => {
                      const next = variants.find((option) => option.id === event.target.value);
                      update(item.key, { variantId: event.target.value, price: next ? (next.priceCents / 100).toFixed(2) : item.price });
                    }}
                  >
                    {variants.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </NativeSelect>
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-medium">
                  Piezas
                  <Input type="number" min={1} max={100} value={item.qty} onChange={(event) => update(item.key, { qty: Math.max(1, Number(event.target.value) || 1) })} className="h-8" />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-medium">
                  Precio c/u
                  <Input value={item.price} onChange={(event) => update(item.key, { price: event.target.value })} className="h-8" inputMode="decimal" />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-medium">
                  {variant?.customizable ? "Nombre en la pieza" : "Texto (opcional)"}
                  <Input value={item.text} maxLength={40} onChange={(event) => update(item.key, { text: event.target.value })} className="h-8" />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-medium">
                  Color
                  <NativeSelect value={item.colorName} onChange={(event) => update(item.key, { colorName: event.target.value })}>
                    <option value="">Sin elegir</option>
                    {colors.map((color) => (
                      <option key={color}>{color}</option>
                    ))}
                  </NativeSelect>
                </label>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Quitar artículo"
                  disabled={items.length === 1}
                  onClick={() => setItems((current) => current.filter((other) => other.key !== item.key))}
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() =>
            setItems((current) => [
              ...current,
              { key: Math.max(...current.map((item) => item.key)) + 1, variantId: first?.id ?? "", qty: 1, price: first ? (first.priceCents / 100).toFixed(2) : "", text: "", colorName: "" },
            ])
          }
        >
          <Plus /> Agregar artículo
        </Button>
      </Card>

      <Card>
        <CardTitle>Entrega y pago</CardTitle>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Entrega
            <NativeSelect name="shippingMethod" defaultValue="pickup">
              {shippingMethods.map((method) => (
                <option key={method} value={method}>
                  {shippingMethodLabels[method]}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Envío (pesos)
            <Input name="shippingPesos" value={shipping} onChange={(event) => setShipping(event.target.value)} inputMode="decimal" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            ¿Ya pagó?
            <NativeSelect name="markPaid" defaultValue="no">
              <option value="no">Todavía no</option>
              <option value="cash">Sí, en efectivo</option>
              <option value="transfer_manual">Sí, por transferencia</option>
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium sm:col-span-3">
            Notas
            <Textarea name="notes" />
          </label>
        </div>
        <p className="mt-3 text-sm">
          Total: <span className="font-semibold tabular-nums">{formatPesos(totalCents)}</span>
        </p>
      </Card>

      <div>
        <Button type="submit">Registrar pedido</Button>
      </div>
    </ActionForm>
  );
}
