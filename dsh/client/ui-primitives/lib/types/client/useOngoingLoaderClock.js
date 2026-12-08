import { useLayoutEffect } from 'react';
import { OngoingLoaderClock } from './ongoingLoaderClock.js';
/**
 * Keep one ongoing loader's CSS animations aligned for the lifetime of its root.
 * @param root - ref to the ongoing loader element; attached before layout effects run.
 */
export function useOngoingLoaderClock(root) {
    useLayoutEffect(() => {
        const element = root.current;
        /* v8 ignore next -- the ref is attached before layout effects run. */
        if (element === null)
            return;
        const clock = new OngoingLoaderClock(element);
        clock.start();
        return () => { clock.stop(); };
    }, [root]);
}
//# sourceMappingURL=useOngoingLoaderClock.js.map