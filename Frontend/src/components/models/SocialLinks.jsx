import React from "react";
import useUikitIcons from "./useUikitIcons";
import { SOCIAL_ICONS, SOCIAL_LABELS } from "../../services/models";

// Social icons for a model: round icon buttons, or pills with the name next to the icon.
export default function SocialLinks({ socials, name, variant = "icons" }) {
  useUikitIcons();
  const entries = Object.entries(socials || {}).filter(([k, v]) => SOCIAL_ICONS[k] && v);
  if (!entries.length) return null;
  return (
    <ul className={`imd-socials is-${variant}`}>
      {entries.map(([k, url]) => (
        <li key={k}>
          <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${name} on ${SOCIAL_LABELS[k]}`} title={SOCIAL_LABELS[k]}>
            <span uk-icon={`icon: ${SOCIAL_ICONS[k]}; ratio: ${variant === "pills" ? 0.9 : 1}`} aria-hidden="true" />
            {variant === "pills" && <span className="imd-social-name">{SOCIAL_LABELS[k]}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}
