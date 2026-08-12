const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** `null` means the API does not expose the figure — say so rather than guess. */
export const formatMoney = (amount: number | null): string => (amount === null ? '—' : money.format(amount));

export const formatDate = (value: string): string => {
    const parsed = new Date(value);

    return Number.isNaN(parsed.getTime()) ? '—' : date.format(parsed);
};
