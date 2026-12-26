import { CredentialScanner } from '@deepseek-ai/dsh-util-text-secrets';
import { CredentialMasks } from './credential-masks.js';
/**
 * Create the credential matcher. Each instance owns a scanner whose memo holds
 * the last queried text until a query for another text, and allocates nothing
 * before it returns a node.
 * @returns the `secret` rule; it reads no Facts, so Facts changes never invalidate its queries.
 */
export function createSecretRule() {
    const scanner = new CredentialScanner();
    const masks = new CredentialMasks();
    return {
        id: 'secret',
        // Same-start ties with other rules draw the credential masked.
        order: 0,
        match: (text, from) => {
            if (!scanner.find(text, from))
                return undefined;
            const { start, end } = scanner;
            // Only a range without a private key block holds just prefixed-format characters.
            return { id: 'secret', start, end, data: { masked: masks.masked(text, scanner.kind, !scanner.privateKey, start, end) } };
        },
    };
}
//# sourceMappingURL=secret-rule.js.map