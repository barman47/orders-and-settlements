import { createFileRoute } from '@tanstack/react-router';

import NewOrderPage from '../pages/NewOrder';
import { pageTitle } from '../utils/pageTitle';

export const Route = createFileRoute('/_authed/orders/new')({
    head: () => ({ meta: [{ title: pageTitle('New order') }] }),
    component: NewOrderPage
});
