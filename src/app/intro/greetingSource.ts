import { useEffect, useState } from 'react';

const greeting = import.meta.env.BASE_URL + 'splash/ghanshyam-greeting.mp3';

/** Keep the ordinary URL for mobile installed-app autoplay, with a complete
 * same-origin blob fallback if a browser cannot read a precached media range.
 * Do not fetch any private files or change the service worker cache policy. */
export function useGreetingSource(enabled = true) {
  const [source, setSource] = useState(greeting);
  const [fallback, setFallback] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled || !fallback) return;
    const controller = new AbortController();
    let objectUrl = '';
    void fetch(greeting, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok || !response.headers.get('content-type')?.includes('audio/')) {
          if (!controller.signal.aborted) setFailed(true);
          return;
        }
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setSource(objectUrl);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [enabled, fallback]);

  function onError() {
    if (source !== greeting) setFailed(true);
    else setFallback(true);
  }

  return { source, failed, onError };
}
