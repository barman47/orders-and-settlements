/**
 * Compares against the end of the current UTC day, not the current instant.
 *
 * A date input sends `yyyy-mm-dd`, which parses to midnight UTC. Measuring
 * against `now` would reject "today" for anyone far enough east that their
 * local date is already ahead of UTC — so the whole of the current UTC day is
 * allowed, and only a genuinely later date is refused.
 */
export default (date: string): boolean => {
    const endOfToday = new Date();
    endOfToday.setUTCHours(23, 59, 59, 999);

    return new Date(date).getTime() > endOfToday.getTime();
};

/** The furthest date the picker should offer, in the `yyyy-mm-dd` it expects. */
export const today = (): string => new Date().toISOString().slice(0, 10);
