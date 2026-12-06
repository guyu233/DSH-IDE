/** Focus for a card whose save was refused: the first field it marked invalid. */
import { useEffect, useRef } from 'react';
/**
 * Move the keyboard to the first invalid field of a card each time a save is
 * refused. The browser scrolls that field into view as it takes focus.
 * @param attempt - count of the card's refused saves.
 * @returns the ref the card puts on its root element.
 */
export function useInvalidFocus(attempt) {
    const card = useRef(null);
    useEffect(() => {
        if (attempt > 0)
            card.current?.querySelector('[aria-invalid="true"]')?.focus();
    }, [attempt]);
    return card;
}
//# sourceMappingURL=useInvalidFocus.js.map