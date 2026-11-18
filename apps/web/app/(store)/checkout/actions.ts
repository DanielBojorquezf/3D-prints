"use server";

import { checkoutSchema, quoteShipping } from "@impresiones/shared";
import { after } from "next/server";

import { notifyOrderEvent } from "@/lib/notifications";
import { expiryFor, getShippingSettings } from "@/lib/orders/settings";
import { applyMercadoPagoOrder, createMercadoPagoOrder, mercadoPagoConfig } from "@/lib/payments/mercadopago";
import { readCart, resolveCartId } from "@/lib/store/cart-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type CheckoutState = {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string>;
  redirectTo?: string;
};

export async function placeOrder(input: unknown): Promise<CheckoutState> {
  const parsed = checkoutSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, message: "Revisa los datos marcados.", fieldErrors };
  }
  const data = parsed.data;

  const cartId = await resolveCartId({ create: false });
  const cart = await readCart(cartId);
  if (!cartId || cart.lines.length === 0) return { ok: false, message: "Tu carrito está vacío. Agrega un producto antes de pagar." };
  if (cart.hasUnavailable) return { ok: false, message: "Quita del carrito los productos que ya no están a la venta." };

  const mp = mercadoPagoConfig();
  if (data.paymentMethod !== "manual" && !mp.configured) {
    return {
      ok: false,
      message: "El pago en línea no está disponible por ahora. Elige «Pagar al recoger o por transferencia directa».",
    };
  }

  const settings = await getShippingSettings();
  const quote = quoteShipping(settings, data.shippingMethod, data.zoneId, cart.subtotalCents);
  if (!quote.ok) return { ok: false, message: quote.message };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const profileId = claims?.claims?.sub ?? null;

  const admin = createAdminClient();
  const { data: order, error } = await admin.rpc("place_order", {
    p_cart_id: cartId,
    p_profile_id: profileId as string,
    p_contact: { name: data.name, email: data.email, phone: data.phone },
    p_shipping_method: data.shippingMethod,
    p_shipping_zone: data.shippingMethod === "local_delivery" ? (data.zoneId ?? "") : "",
    p_shipping_address: data.shippingMethod === "pickup" ? {} : data.address,
    p_shipping_cents: quote.cents,
    p_payment_method: data.paymentMethod,
    p_notes: data.notes,
    p_expires_at: expiryFor(data.paymentMethod),
  });
  if (error || !order) {
    return { ok: false, message: error?.message ?? "No se pudo crear el pedido. Intenta de nuevo." };
  }

  if (data.paymentMethod === "oxxo" || data.paymentMethod === "spei") {
    try {
      const mpOrder = await createMercadoPagoOrder(
        { id: order.id, number: order.number, totalCents: order.total_cents, email: data.email, name: data.name },
        data.paymentMethod,
      );
      await applyMercadoPagoOrder(mpOrder, data.paymentMethod);
    } catch (problem) {
      // El pedido ya existe y apartó stock; la página del pedido ofrece generar la ficha otra vez.
      console.error(`Ficha de pago de ${order.number}`, problem);
    }
  }

  after(async () => {
    await notifyOrderEvent(order.id, "order_received");
    if (data.paymentMethod !== "card") await notifyOrderEvent(order.id, "payment_instructions");
  });

  return {
    ok: true,
    message: `Pedido ${order.number} creado.`,
    redirectTo: `/pedido/${order.number}?t=${order.public_token}`,
  };
}
