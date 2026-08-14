import { createFileRoute } from '@tanstack/react-router';

import OrderDetailPage from '../pages/OrderDetail';
import { pageTitle } from '../utils/pageTitle';

// `/orders/new` is a static segment, so it still wins over this dynamic one.
export const Route = createFileRoute('/_authed/orders/$orderId')({
    // Static rather than the customer's name: that is not known until the order
    // has loaded, and this route reads its data from a query in the component
    // rather than a route loader, so `head` has nothing to name it with.
    head: () => ({ meta: [{ title: pageTitle('Order') }] }),
    component: OrderDetailPage
});
