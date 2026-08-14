import { createFileRoute } from '@tanstack/react-router';

import EditOrderPage from '../pages/EditOrder';
import { pageTitle } from '../utils/pageTitle';

// The trailing underscore on $orderId opts this route out of nesting under the
// order detail route. Without it, /orders/:id/edit matches the detail route as a
// parent, which has no <Outlet /> — so the edit form never renders.
export const Route = createFileRoute('/_authed/orders/$orderId_/edit')({
    head: () => ({ meta: [{ title: pageTitle('Edit order') }] }),
    component: EditOrderPage
});
