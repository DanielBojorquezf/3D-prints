"use server";

import { addToCartSchema } from "@impresiones/shared";
import { z } from "zod";

import { readCart, resolveCartId, type CartView } from "@/lib/store/cart-server";
import { createAdminClient } from "@/lib/supabase/admin";

export type CartResult = { ok: boolean; message: string; cart: CartView };

function canonical(value: unknown) {
  const record = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return JSON.stringify(Object.keys(record).sort().map((key) => [key, record[key]]));
}

export async function getCartSummary(): Promise<CartView> {
  return readCart(await resolveCartId({ create: false }));
}

export async function addCartItem(input: unknown): Promise<CartResult> {
  const parsed = addToCartSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Revisa el producto.", cart: await getCartSummary() };
  }
  const { variantId, qty, params } = parsed.data;
  const admin = createAdminClient();

  const { data: variant } = await admin
    .from("variants")
    .select("id, price_cents, is_active, customizable, products ( name, status, is_visible_in_store, archived_at )")
    .eq("id", variantId)
    .maybeSingle();
  const product = variant?.products;
  if (!variant || !variant.is_active || !product || product.status !== "active" || !product.is_visible_in_store || product.archived_at) {
    return { ok: false, message: "Este producto ya no está a la venta.", cart: await getCartSummary() };
  }
  if (variant.customizable && !params.text) {
    return { ok: false, message: "Escribe el nombre que va en la pieza.", cart: await getCartSummary() };
  }
  const cleanParams = variant.customizable ? params : { ...(params.colorName ? { colorName: params.colorName } : {}) };

  const cartId = await resolveCartId({ create: true });
  if (!cartId) return { ok: false, message: "No se pudo abrir tu carrito. Recarga la página.", cart: await getCartSummary() };

  const { data: lines } = await admin.from("cart_items").select("id, qty, params").eq("cart_id", cartId).eq("variant_id", variantId);
  const same = (lines ?? []).find((line) => canonical(line.params) === canonical(cleanParams));
  const { error } = same
    ? await admin
        .from("cart_items")
        .update({ qty: Math.min(same.qty + qty, 20), unit_price_cents: variant.price_cents })
        .eq("id", same.id)
    : await admin
        .from("cart_items")
        .insert({ cart_id: cartId, variant_id: variantId, qty, params: cleanParams, unit_price_cents: variant.price_cents });
  if (error) return { ok: false, message: `No se agregó al carrito: ${error.message}`, cart: await readCart(cartId) };

  return { ok: true, message: `${product.name} agregado al carrito.`, cart: await readCart(cartId) };
}

const quantitySchema = z.object({ lineId: z.string().uuid(), qty: z.number().int().min(0).max(20) });

export async function updateCartItem(lineId: string, qty: number): Promise<CartResult> {
  const parsed = quantitySchema.safeParse({ lineId, qty });
  const cartId = await resolveCartId({ create: false });
  if (!parsed.success || !cartId) {
    return { ok: false, message: "La cantidad va de 1 a 20 piezas.", cart: await readCart(cartId) };
  }
  const admin = createAdminClient();
  const { error } =
    parsed.data.qty === 0
      ? await admin.from("cart_items").delete().eq("id", parsed.data.lineId).eq("cart_id", cartId)
      : await admin.from("cart_items").update({ qty: parsed.data.qty }).eq("id", parsed.data.lineId).eq("cart_id", cartId);
  if (error) return { ok: false, message: `No se actualizó el carrito: ${error.message}`, cart: await readCart(cartId) };
  return { ok: true, message: parsed.data.qty === 0 ? "Producto quitado del carrito." : "Cantidad actualizada.", cart: await readCart(cartId) };
}
