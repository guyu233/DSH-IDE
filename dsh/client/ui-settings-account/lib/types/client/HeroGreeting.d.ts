import type { HocShare, HostObservable, InjectFace, PropsLocale, SlotMap } from '@deepseek-ai/dsh-client-ui-slots/client';
import type { AccountSnapshot } from './AccountSection.tsx';
/** Injected share of the account greeting layer. */
export interface HeroGreetingInjected {
    hooks: {
        account: HostObservable<AccountSnapshot>;
    };
}
/** The account state, the account copy, and the default headline the layer wraps. */
type HeroGreetingProps = PropsLocale<'settings.account'> & InjectFace<HeroGreetingInjected> & HocShare<SlotMap['conversation.hero.headline']>;
/**
 * Greet a signed-in account in place of the default headline text. The device clock decides once, when
 * this home appears, whether it greets and with which line; the greeting shows only while the account is signed in.
 * @param props - the account state, the account copy, and the default headline.
 * @returns the greeting, or the default headline unchanged.
 */
export declare function HeroGreeting({ children, t, useAccount }: HeroGreetingProps): string | number | bigint | boolean | import("react").JSX.Element | Iterable<import("react").ReactNode> | Promise<string | number | bigint | boolean | import("react").ReactPortal | import("react").ReactElement<unknown, string | import("react").JSXElementConstructor<any>> | Iterable<import("react").ReactNode> | null | undefined> | null | undefined;
export {};
//# sourceMappingURL=HeroGreeting.d.ts.map