import { jsx as _jsx } from "react/jsx-runtime";
import styles from './ModelsSection.module.css';
/**
 * Render the guide link on a line of its own.
 * @param props - the localizer.
 * @returns the link paragraph.
 */
export function ModelsGuideLink(props) {
    const { t } = props;
    return (_jsx("p", { className: styles['guideNote'], children: _jsx("a", { className: styles['guideLink'], href: t('modelsGuideUrl'), target: "_blank", rel: "noopener noreferrer", children: t('modelsGuide') }) }));
}
//# sourceMappingURL=ModelsGuideLink.js.map