import { createFileRoute } from '@tanstack/react-router';

import OrderDetailPage from '../pages/OrderDetail';

export const Route = createFileRoute('/_authed/orders/$orderId')({ component: OrderDetailPage });
