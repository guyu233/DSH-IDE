import { jsx as _jsx } from "react/jsx-runtime";
/** Account layer of the blank-home headline: greets a signed-in account by the time of day in some appearances of its blank home. */
import { useState } from 'react';
import css from './HeroGreeting.module.css';
/** Lines from 11:00 to 17:59; the minute a home appears in picks one, so each takes a third of daytime greetings. */
const DAYTIME_GREETINGS = ['greetingCreateToday', 'greetingDeepDive', 'greetingWelcomeBack'];
/**
 * Choose the greeting of a blank home. A home greets when the second it appeared in ends in 0, 1, or 2, so three of
 * ten appearances greet and a fixed clock reproduces the outcome.
 * @param at - device-local time the blank home appeared.
 * @returns the line of that hour, picked by the minute from 11:00 to 17:59, or undefined when the home keeps the
 * default headline.
 */
function greetingAt(at) {
    if (at.getSeconds() % 10 >= 3)
        return undefined;
    const hour = at.getHours();
    if (hour < 5)
        return 'greetingLateNight';
    if (hour < 11)
        return 'greetingMorning';
    if (hour < 18)
        return DAYTIME_GREETINGS[at.getMinutes() % DAYTIME_GREETINGS.length];
    return 'greetingEvening';
}
/**
 * Greet a signed-in account in place of the default headline text. The device clock decides once, when
 * this home appears, whether it greets and with which line; the greeting shows only while the account is signed in.
 * @param props - the account state, the account copy, and the default headline.
 * @returns the greeting, or the default headline unchanged.
 */
export function HeroGreeting({ children, t, useAccount }) {
    const [greeting] = useState(() => greetingAt(new Date()));
    const signedIn = useAccount(snapshot => snapshot.view?.status === 'credential-stored');
    if (greeting === undefined || !signedIn)
        return children;
    return _jsx("span", { className: css.greeting, children: t(greeting) });
}
//# sourceMappingURL=HeroGreeting.js.map