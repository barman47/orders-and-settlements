import { createFileRoute } from '@tanstack/react-router';

import NewOrderPage from '../pages/NewOrder';

export const Route = createFileRoute('/orders/new')({ component: NewOrderPage });
