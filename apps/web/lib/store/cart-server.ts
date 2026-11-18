import "server-only";

import { cartCount, cartSubtotal } from "@impresiones/shared";
import { cookies } from "next/headers";

import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Carrito persistente (§4.5). Los invitados lo encuentran con la cookie httpOnly `carrito`; con sesión se usa
 * el carrito del perfil y el de invitado se fusiona en él. Las tablas no se escriben desde el navegador:
 * todo pasa por este módulo con la service role, después de validar en las Server Actions.
 */
export const CART_COOKIE = "carrito";
const CART_MAX_AGE = 60 * 60 * 24 * 60;

export type CartLineView = {
  id: string;
  variantId: string;
  productSlug: string;
  productName: string;
  variantName: string;
  qty: number;
  params: { text?: string; colorName?: string };
  /** Precio vigente del catálogo (revalidado en el servidor). */
  unitPriceCents: number;
  /** Precio con el que se agregó. */
  addedPriceCents: number;
  available: boolean;
};

export type CartView = {
  cartId: string | null;
  lines: CartLineView[];
  subtotalCents: number;
  count: number;
  hasUnavailable: boolean;
};

const emptyCart: CartView = { cartId: null, lines: [], subtotalCents: 0, count: 0, hasUnavailable: false };

async function sessionUserId() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub ?? null;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Mueve las líneas del carrito de invitado al del perfil (sumando cantidades) y borra el de invitado. */
async function mergeGuestCart(guestCartId: string, profileCartId: string) {
  const admin = createAdminClient();
  const { data: guestLines } = await admin
    .from("cart_items")
    .select("variant_id, qty, params, params_hash, preview_png_path, unit_price_cents")
    .eq("cart_id", guestCartId);
  const { data: ownLines } = await admin.from("cart_items").select("id, variant_id, params_hash, qty").eq("cart_id", profileCartId);
  for (const line of guestLines ?? []) {
    const same = (ownLines ?? []).find((own) => own.variant_id === line.variant_id && own.params_hash === line.params_hash);
    if (same) {
      await admin.from("cart_items").update({ qty: Math.min(same.qty + line.qty, 20) }).eq("id", same.id);
    } else {
      await admin.from("cart_items").insert({
        cart_id: profileCartId,
        variant_id: line.variant_id,
        qty: line.qty,
        params: line.params,
        preview_png_path: line.preview_png_path,
        unit_price_cents: line.unit_price_cents,
      });
    }
  }
  await admin.from("carts").delete().eq("id", guestCartId);
}

/**
 * Id del carrito de esta visita. Con `create`, lo crea y fija la cookie (solo en Server Actions o Route Handlers).
 */
export async function resolveCartId(options: { create: boolean }): Promise<string | null> {
  const admin = createAdminClient();
  const cookieStore = await cookies();
  const token = cookieStore.get(CART_COOKIE)?.value ?? "";
  const userId = await sessionUserId();

  const { data: guest } = uuidPattern.test(token)
    ? await admin.from("carts").select("id, profile_id").eq("token", token).maybeSingle()
    : { data: null };

  if (userId) {
    const { data: own } = await admin.from("carts").select("id").eq("profile_id", userId).maybeSingle();
    if (own) {
      if (guest && guest.profile_id === null && guest.id !== own.id) await mergeGuestCart(guest.id, own.id);
      return own.id;
    }
    if (guest && guest.profile_id === null) {
      await admin.from("carts").update({ profile_id: userId }).eq("id", guest.id);
      return guest.id;
    }
    if (!options.create) return null;
    const { data: created, error } = await admin.from("carts").insert({ profile_id: userId }).select("id").single();
    if (error) throw new Error(`No se creó el carrito: ${error.message}`);
    return created.id;
  }

  if (guest && guest.profile_id === null) return guest.id;
  if (!options.create) return null;

  const { data: created, error } = await admin.from("carts").insert({}).select("id, token").single();
  if (error) throw new Error(`No se creó el carrito: ${error.message}`);
  cookieStore.set(CART_COOKIE, created.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: CART_MAX_AGE,
    path: "/",
  });
  return created.id;
}

type LineRow = {
  id: string;
  variant_id: string;
  qty: number;
  params: unknown;
  unit_price_cents: number;
  variants: {
    name: string;
    price_cents: number;
    is_active: boolean;
    products: { name: string; slug: string; status: string; is_visible_in_store: boolean; archived_at: string | null } | null;
  } | null;
};

export async function readCart(cartId: string | null): Promise<CartView> {
  if (!cartId) return emptyCart;
  const { data, error } = await createAdminClient()
    .from("cart_items")
    .select(
      "id, variant_id, qty, params, unit_price_cents, created_at, variants ( name, price_cents, is_active, products ( name, slug, status, is_visible_in_store, archived_at ) )",
    )
    .eq("cart_id", cartId)
    .order("created_at");
  if (error) throw new Error(`No se pudo leer el carrito: ${error.message}`);

  const lines = (data as unknown as LineRow[]).map((row): CartLineView => {
    const product = row.variants?.products ?? null;
    const params = (typeof row.params === "object" && row.params !== null ? row.params : {}) as CartLineView["params"];
    return {
      id: row.id,
      variantId: row.variant_id,
      productSlug: product?.slug ?? "",
      productName: product?.name ?? "Producto",
      variantName: row.variants?.name ?? "",
      qty: row.qty,
      params,
      unitPriceCents: row.variants?.price_cents ?? row.unit_price_cents,
      addedPriceCents: row.unit_price_cents,
      available: Boolean(
        row.variants?.is_active && product && product.status === "active" && product.is_visible_in_store && !product.archived_at,
      ),
    };
  });
  const sellable = lines.filter((line) => line.available);
  return {
    cartId,
    lines,
    subtotalCents: cartSubtotal(sellable.map((line) => ({ unitPriceCents: line.unitPriceCents, qty: line.qty }))),
    count: cartCount(lines),
    hasUnavailable: lines.some((line) => !line.available),
  };
}

export async function getCart(): Promise<CartView> {
  return readCart(await resolveCartId({ create: false }));
}
