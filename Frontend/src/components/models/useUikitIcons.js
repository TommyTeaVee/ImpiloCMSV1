import { useEffect } from "react";

// Loads UIkit's icon set in the browser only (never on the server), so <span uk-icon="instagram"> draws.
let loading = null;
export default function useUikitIcons() {
  useEffect(() => {
    if (!loading) {
      loading = Promise.all([import("uikit"), import("uikit/dist/js/uikit-icons.js")])
        .then(([u, i]) => {
          const UIkit = u.default || u;
          const Icons = i.default || i;
          UIkit.use(Icons);
        })
        .catch(() => { loading = null; });
    }
  }, []);
}
