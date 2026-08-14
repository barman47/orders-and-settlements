import { createFileRoute } from '@tanstack/react-router';

import OrderDetailPage from '../pages/OrderDetail';

export const Route = createFileRoute('/orders/$orderId')({ component: OrderDetailPage });
