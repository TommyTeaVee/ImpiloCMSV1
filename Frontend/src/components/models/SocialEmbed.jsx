import React, { useEffect, useState } from "react";
import { PROVIDER_LABELS } from "../../services/models";

// A social post shown as the real post (Instagram, TikTok, Facebook, X, LinkedIn, Pinterest, YouTube) with
// react-social-media-embed. Loaded in the browser only; until it loads (or if a platform refuses), the
// platform's own embed frame or a link card is shown instead.
const COMPONENTS = {
  instagram: "InstagramEmbed", tiktok: "TikTokEmbed", facebook: "FacebookEmbed", x: "XEmbed",
  linkedin: "LinkedInEmbed", pinterest: "PinterestEmbed", youtube: "YouTubeEmbed",
};

let lib = null;
const loadLib = () => (lib ||= import("react-social-media-embed").catch(() => { lib = null; return null; }));

export default function SocialEmbed({ item }) {
  const provider = item.embed?.provider;
  const [Comp, setComp] = useState(null);

  useEffect(() => {
    let alive = true;
    if (COMPONENTS[provider]) {
      loadLib().then((m) => { if (alive && m?.[COMPONENTS[provider]]) setComp(() => m[COMPONENTS[provider]]); });
    }
    return () => { alive = false; };
  }, [provider]);

  if (Comp) {
    const extra = provider === "linkedin" ? { postUrl: item.url, height: 570 } : provider === "pinterest" ? { height: 600 } : {};
    return <div className="imd-social-embed"><Comp url={item.url} width="100%" {...extra} /></div>;
  }
  if (item.embed?.src) {
    return (
      <div className={`imd-social-embed is-frame is-${provider}`}>
        <iframe src={item.embed.src} title={`${PROVIDER_LABELS[provider] || "Social"} post`} loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; clipboard-write" allowFullScreen />
      </div>
    );
  }
  return (
    <a className="imd-social-card" href={item.url} target="_blank" rel="noopener noreferrer">
      <span>{PROVIDER_LABELS[provider] || "Social"}</span>
      <strong>View the post ↗</strong>
    </a>
  );
}
