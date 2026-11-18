-- Los privilegios por defecto de Supabase dan ALL sobre cada tabla nueva a anon y authenticated, así que
-- los GRANT por columna de 000006 y 000007 no restringían nada: con RLS de UPDATE, el equipo podía escribir
-- saldos (remaining_g, qty_on_hand) o el estado del pedido sin pasar por las funciones. Aquí se quita todo
-- y se vuelve a dar solo lo necesario.

revoke all on public.stock_items, public.filaments, public.spools, public.inventory_movements,
  public.inventory_reconciliation, public.carts, public.cart_items, public.orders, public.order_items,
  public.order_item_costs, public.payments, public.order_events, public.webhook_events, public.print_jobs
from anon, authenticated;
revoke all on sequence public.order_number_seq from anon, authenticated;
revoke all on sequence public.inventory_movements_id_seq, public.order_events_id_seq, public.webhook_events_id_seq
from anon, authenticated;

-- Inventario: lectura para el equipo (RLS) y escritura de saldos solo por funciones.
grant select on public.stock_items, public.filaments, public.spools, public.inventory_movements,
  public.inventory_reconciliation to authenticated;
grant insert (variant_id, params, label, min_qty, location) on public.stock_items to authenticated;
grant update (label, min_qty, location) on public.stock_items to authenticated;
grant insert, update, delete on public.filaments to authenticated;
grant update (note, purchased_at, purchase_cost_cents) on public.spools to authenticated;

-- Ventas: el estado del pedido cambia solo con transition_order.
grant select on public.carts, public.cart_items, public.orders, public.order_items, public.payments,
  public.order_events, public.print_jobs, public.order_item_costs to authenticated;
grant update (notes, internal_notes, tracking_code, shipping_address, needs_review, review_reason) on public.orders to authenticated;
grant update (final_3mf_path, preview_path) on public.order_items to authenticated;
grant insert (order_id, kind, message, is_internal, actor_id) on public.order_events to authenticated;
grant usage on sequence public.order_events_id_seq to authenticated;
grant insert (stock_item_id, variant_id, model_version_id, slice_result_id, title, qty, priority, estimated_seconds, colors, notes)
  on public.print_jobs to authenticated;
grant update (priority, notes) on public.print_jobs to authenticated;
