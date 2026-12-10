"use client";

import {
  formatPesos,
  paymentMethodLabels,
  quoteShipping,
  shippingMethodLabels,
  type PaymentMethod,
  type ShippingMethod,
  type ShippingSettings,
} from "@impresiones/shared";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { placeOrder } from "@/app/(store)/checkout/actions";
import { clearCart } from "@/lib/store/cart";

type Line = { id: string; name: string; detail: string; qty: number; totalCents: number };

const inputClass =
  "h-12 w-full rounded-panel border border-linea bg-blanco px-4 text-marino aria-[invalid=true]:border-marino";

function Field({
  label,
  name,
  error,
  hint,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; error?: string; hint?: string }) {
  const describedBy = error || hint ? `${name}-help` : undefined;
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <input name={name} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={inputClass} {...props} />
      {error || hint ? (
        <span id={describedBy} className={`text-sm ${error ? "font-semibold" : "text-pizarra"}`}>
          {error || hint}
        </span>
      ) : null}
    </label>
  );
}

export function CheckoutForm({
  lines,
  subtotalCents,
  blocked,
  settings,
  onlinePayments,
  defaults,
}: {
  lines: Line[];
  subtotalCents: number;
  blocked: boolean;
  settings: ShippingSettings;
  onlinePayments: boolean;
  defaults: { name: string; email: string };
}) {
  const router = useRouter();
  const methods = (["pickup", "local_delivery", "parcel"] as const).filter((method) => settings[method].enabled);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>(methods[0] ?? "pickup");
  const [zoneId, setZoneId] = useState(settings.local_delivery.zones[0]?.id ?? "");
  const payments: PaymentMethod[] = onlinePayments ? ["card", "oxxo", "spei", "manual"] : ["manual"];
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(payments[0] ?? "manual");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  const quote = quoteShipping(settings, shippingMethod, shippingMethod === "local_delivery" ? zoneId : null, subtotalCents);
  const shippingCents = quote.ok ? quote.cents : 0;
  const needsAddress = shippingMethod !== "pickup";

  function submit(form: FormData) {
    const text = (key: string) => String(form.get(key) ?? "");
    const payload = {
      name: text("name"),
      email: text("email"),
      phone: text("phone"),
      shippingMethod,
      zoneId: shippingMethod === "local_delivery" ? zoneId : null,
      address: needsAddress
        ? {
            street: text("street"),
            extNumber: text("extNumber"),
            intNumber: text("intNumber"),
            neighborhood: text("neighborhood"),
            city: text("city"),
            state: text("state"),
            zip: text("zip"),
            references: text("references"),
          }
        : null,
      paymentMethod,
      notes: text("notes"),
    };
    startTransition(async () => {
      const result = await placeOrder(payload);
      setErrors(result.fieldErrors ?? {});
      setMessage(result.ok ? "" : result.message);
      if (result.ok && result.redirectTo) {
        clearCart();
        router.push(result.redirectTo);
      }
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit(new FormData(event.currentTarget));
      }}
      className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px]"
      noValidate
    >
      <div className="flex flex-col gap-10">
        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="display mb-4 text-2xl">Contacto</legend>
          <div className="sm:col-span-2">
            <Field label="Nombre" name="name" autoComplete="name" defaultValue={defaults.name} error={errors.name} required />
          </div>
          <Field
            label="Correo"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={defaults.email}
            error={errors.email}
            hint="Aquí te mandamos la confirmación y el seguimiento."
            required
          />
          <Field label="Teléfono (WhatsApp)" name="phone" type="tel" autoComplete="tel" error={errors.phone} required />
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="display mb-4 text-2xl">Entrega</legend>
          {methods.map((method) => {
            const option = quoteShipping(settings, method, method === "local_delivery" ? zoneId : null, subtotalCents);
            return (
              <label
                key={method}
                className="flex cursor-pointer items-start gap-3 rounded-panel border border-linea bg-blanco p-4 has-[:checked]:border-marino"
              >
                <input
                  type="radio"
                  name="shippingMethod"
                  value={method}
                  checked={shippingMethod === method}
                  onChange={() => setShippingMethod(method)}
                  className="mt-1 size-4 accent-naranja"
                />
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold">
                    {settings[method].label || shippingMethodLabels[method]}
                  </span>
                  <span className="text-sm text-pizarra">
                    {method === "pickup"
                      ? settings.pickup.details || "Sin costo. Te avisamos cuando esté listo."
                      : method === "local_delivery"
                        ? "Costo según tu zona."
                        : `${settings.parcel.carrier ? `${settings.parcel.carrier}, ` : ""}a todo México.`}
                  </span>
                </span>
                <span className="numeric">{option.ok ? (option.cents === 0 ? "Gratis" : formatPesos(option.cents)) : ""}</span>
              </label>
            );
          })}
          {shippingMethod === "local_delivery" ? (
            <label className="flex max-w-sm flex-col gap-1.5">
              <span className="text-sm font-semibold">Zona</span>
              <select
                value={zoneId}
                onChange={(event) => setZoneId(event.target.value)}
                aria-invalid={errors.zoneId ? true : undefined}
                className="h-12 rounded-panel border border-linea bg-blanco px-4"
              >
                {settings.local_delivery.zones.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name} · {formatPesos(zone.cents)}
                  </option>
                ))}
              </select>
              {errors.zoneId ? <span className="text-sm font-semibold">{errors.zoneId}</span> : null}
            </label>
          ) : null}
          {!quote.ok ? <p className="text-sm font-semibold">{quote.message}</p> : null}
        </fieldset>

        {needsAddress ? (
          <fieldset className="grid gap-4 sm:grid-cols-6">
            <legend className="display mb-4 text-2xl">Dirección</legend>
            <div className="sm:col-span-4">
              <Field label="Calle" name="street" autoComplete="address-line1" error={errors["address.street"]} />
            </div>
            <div className="sm:col-span-1">
              <Field label="Núm. ext." name="extNumber" error={errors["address.extNumber"]} />
            </div>
            <div className="sm:col-span-1">
              <Field label="Núm. int." name="intNumber" error={errors["address.intNumber"]} />
            </div>
            <div className="sm:col-span-3">
              <Field label="Colonia" name="neighborhood" error={errors["address.neighborhood"]} />
            </div>
            <div className="sm:col-span-3">
              <Field label="Código postal" name="zip" inputMode="numeric" autoComplete="postal-code" error={errors["address.zip"]} />
            </div>
            <div className="sm:col-span-3">
              <Field label="Ciudad o municipio" name="city" autoComplete="address-level2" error={errors["address.city"]} />
            </div>
            <div className="sm:col-span-3">
              <Field label="Estado" name="state" autoComplete="address-level1" error={errors["address.state"]} />
            </div>
            <div className="sm:col-span-6">
              <Field label="Referencias" name="references" hint="Entre qué calles, color de la fachada." error={errors["address.references"]} />
            </div>
            {errors.address ? <p className="text-sm font-semibold sm:col-span-6">{errors.address}</p> : null}
          </fieldset>
        ) : null}

        <fieldset className="flex flex-col gap-3">
          <legend className="display mb-4 text-2xl">Pago</legend>
          {!onlinePayments ? (
            <p className="rounded-panel border border-linea bg-blanco p-4 text-sm">
              El pago con tarjeta, OXXO y SPEI no está disponible por ahora. Haz tu pedido y paga al recoger o por
              transferencia; te mandamos los datos por correo.
            </p>
          ) : null}
          {payments.map((method) => (
            <label
              key={method}
              className="flex cursor-pointer items-center gap-3 rounded-panel border border-linea bg-blanco p-4 has-[:checked]:border-marino"
            >
              <input
                type="radio"
                name="paymentMethod"
                value={method}
                checked={paymentMethod === method}
                onChange={() => setPaymentMethod(method)}
                className="size-4 accent-naranja"
              />
              <span className="font-semibold">{paymentMethodLabels[method]}</span>
            </label>
          ))}
          <p className="text-sm text-pizarra">
            {paymentMethod === "card"
              ? "En el siguiente paso escribes los datos de tu tarjeta. Los procesa Mercado Pago; no los guardamos."
              : paymentMethod === "manual"
                ? settings.manual_payment_instructions
                : "Te damos una ficha con 3 días para pagar. Apartamos tus piezas mientras tanto."}
          </p>
          <label className="mt-2 flex flex-col gap-1.5">
            <span className="text-sm font-semibold">Notas del pedido (opcional)</span>
            <textarea name="notes" maxLength={500} rows={3} className="rounded-panel border border-linea bg-blanco p-4" />
          </label>
        </fieldset>
      </div>

      <aside className="flex h-fit flex-col gap-4 rounded-panel bg-blanco p-5 lg:sticky lg:top-24">
        <h2 className="text-lg font-semibold">Resumen</h2>
        <ul className="flex flex-col gap-3 text-sm">
          {lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-3">
              <span>
                {line.qty} × {line.name}
                {line.detail ? <span className="block text-pizarra">{line.detail}</span> : null}
              </span>
              <span className="numeric">{formatPesos(line.totalCents)}</span>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-2 border-t border-linea pt-4">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd className="numeric">{formatPesos(subtotalCents)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Envío</dt>
            <dd className="numeric">{quote.ok ? (shippingCents === 0 ? "Gratis" : formatPesos(shippingCents)) : "—"}</dd>
          </div>
          <div className="flex justify-between text-lg font-semibold">
            <dt>Total</dt>
            <dd className="numeric">{formatPesos(subtotalCents + shippingCents)}</dd>
          </div>
        </dl>
        <button
          type="submit"
          disabled={pending || blocked || !quote.ok}
          className="inline-flex h-12 items-center justify-center rounded-pill bg-naranja px-5 font-semibold text-marino disabled:opacity-50"
        >
          {pending ? "Creando pedido…" : paymentMethod === "card" ? "Continuar al pago con tarjeta" : "Hacer pedido"}
        </button>
        <p role="status" className="text-sm font-semibold">
          {blocked ? "Quita del carrito los productos que ya no están a la venta." : message}
        </p>
      </aside>
    </form>
  );
}
