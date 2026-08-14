import { createFileRoute } from '@tanstack/react-router';

import EditOrderPage from '../pages/EditOrder';

export const Route = createFileRoute('/orders/$orderId/edit')({ component: EditOrderPage });
