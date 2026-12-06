/** Ordering for the General Settings group ledger. */
/**
 * Compare two group registrations by their declared order.
 * @param a - first registration.
 * @param b - second registration.
 * @returns a negative value when the first registration sorts first.
 */
export function compareGroupOrder(a, b) {
    return (a.options.order ?? 0) - (b.options.order ?? 0);
}
//# sourceMappingURL=group-order.js.map