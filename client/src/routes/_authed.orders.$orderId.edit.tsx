import { createFileRoute } from '@tanstack/react-router';

import EditOrderPage from '../pages/EditOrder';

export const Route = createFileRoute('/_authed/orders/$orderId/edit')({ component: EditOrderPage });
