import { createFileRoute } from '@tanstack/react-router';

import NewOrderPage from '../pages/NewOrder';

export const Route = createFileRoute('/_authed/orders/new')({ component: NewOrderPage });
