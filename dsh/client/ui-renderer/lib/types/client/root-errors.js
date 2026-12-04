/** Collects the uncaught errors React 19 reports during one synchronous root operation. */
export class RootErrorCapture {
    captured;
    /** Options to pass when the root is created. */
    options = {
        onUncaughtError: (error) => {
            if (this.captured === undefined)
                globalThis.reportError(error);
            else
                this.captured.push(error);
        },
    };
    /**
     * Run one synchronous root operation, such as a `flushSync` render or `root.unmount()`.
     * @param operation - Operation whose uncaught render and commit errors belong to the caller.
     * @returns The operation's result when neither it nor React reported an error.
     * @throws The single error thrown or reported, or an `AggregateError` naming every one.
     */
    run(operation) {
        const outer = this.captured;
        const captured = [];
        this.captured = captured;
        try {
            const result = operation();
            if (captured.length === 0)
                return result;
        }
        catch (error) {
            captured.unshift(error);
        }
        finally {
            this.captured = outer;
        }
        throw captured.length === 1 ? captured[0] : new AggregateError(captured, 'renderer: React root operation failed');
    }
}
//# sourceMappingURL=root-errors.js.map