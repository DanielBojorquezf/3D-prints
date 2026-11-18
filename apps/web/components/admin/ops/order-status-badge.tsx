import { orderStatusLabels, type OrderStatus } from "@impresiones/shared";

import { Badge } from "@/components/admin/ui/badge";

const variants: Record<OrderStatus, "default" | "secondary" | "outline" | "success" | "warning" | "destructive"> = {
  pending_payment: "warning",
  paid: "default",
  in_queue: "secondary",
  printing: "default",
  post_processing: "secondary",
  ready: "success",
  shipped: "secondary",
  delivered: "success",
  picked_up: "success",
  cancelled: "outline",
  refunded: "outline",
  expired: "outline",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge variant={variants[status]}>{orderStatusLabels[status]}</Badge>;
}
