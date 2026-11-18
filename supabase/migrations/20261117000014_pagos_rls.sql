-- spec §2: el taller (lab) ve pedidos, pero no los datos de pago.
drop policy "payments: visibles con su pedido" on public.payments;

create policy "payments: ventas, admin y el cliente de su pedido" on public.payments for select to authenticated
using (
  public.has_role(array['owner', 'admin', 'ventas']::public.user_role[])
  or exists (
    select 1 from public.orders o where o.id = order_id and o.profile_id = auth.uid() and auth.uid() is not null
  )
);
