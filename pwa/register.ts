/* Service worker registration, update detection, and the version readout.

   A classic script rather than a module, and loaded during parse rather than on
   load, so the worker is being checked while the rest of the page is still
   arriving. `pwa/updates.js` is the module-side read of what it finds. */
(function () {
  /* The app reads this and re-renders on the 'swinfo' event. */
  const info = (window.__swInfo ??= { version: null, update: false });

  /* Worker messages are untyped data. Read them through these two guards. */
  const typeOf = (data: unknown): unknown =>
    typeof data === "object" && data !== null && "type" in data
      ? data.type
      : undefined;
  const versionOf = (
    data: unknown,
  ): { version: string; build: string } | null =>
    typeof data === "object" &&
    data !== null &&
    "type" in data &&
    data.type === "version" &&
    "version" in data &&
    typeof data.version === "string" &&
    "build" in data &&
    typeof data.build === "string"
      ? { version: data.version, build: data.build }
      : null;

  const set = (patch: Partial<SwInfo>) => {
    Object.assign(info, patch);
    dispatchEvent(new Event("swinfo"));
  };

  /* Checking is silent. Finding something only raises a flag the panel reads,
     so the offer sits beside the version it would replace, and the reload is
     always the reader's press. */
  const offerUpdate = () => {
    if (!info.update) set({ update: true });
  };

  let reloading = false;
  window.__applyUpdate = () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  };

  if (!("serviceWorker" in navigator)) return;
  const sw = navigator.serviceWorker;

  /* The worker answers on a private port rather than by broadcasting, so a
     reply cannot be confused with an announcement. */
  function askVersion() {
    if (!sw.controller) return;
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => {
      const v = versionOf(e.data);
      if (v) set(v);
    };
    sw.controller.postMessage({ type: "version" }, [channel.port2]);
  }

  /* An uncontrolled page is a first launch: the worker installing and claiming
     fires controllerchange with nothing new anywhere. Only a change of script
     URL under an existing controller is a genuine update. */
  let hadController = !!sw.controller;
  let priorURL = sw.controller?.scriptURL;

  sw.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true;
      priorURL = sw.controller?.scriptURL;
      askVersion();
      return;
    }
    if (sw.controller && sw.controller.scriptURL !== priorURL) {
      priorURL = sw.controller.scriptURL;
      return;
    }
    offerUpdate();
  });

  /* The worker refetches the shell behind every launch and says so only when
     the bytes actually differ, so a deploy that changes nothing stays quiet. */
  sw.addEventListener("message", (e) => {
    if (typeOf(e.data) === "content-updated") offerUpdate();
    const v = versionOf(e.data);
    if (v) set(v);
  });

  /* addEventListener alone leaves this queue shut — only assigning onmessage
     or calling startMessages() opens it — so a content-updated posted while the
     page was still parsing would be queued and never delivered. The version
     readout is unaffected: a MessageChannel port has no such gate. */
  /* Typed as always present, but older WebKit lacks it. */
  (sw as Partial<ServiceWorkerContainer>).startMessages?.();

  sw.register("sw.js", { scope: "./" })
    .then((registration) => {
      askVersion();
      const check = () => {
        /* A failed check (offline) is not an error worth reporting. */
        if (document.visibilityState === "visible") {
          registration.update().catch(() => undefined);
        }
      };
      addEventListener("visibilitychange", check);
      /* Registering is itself a check, so a reload always asks. This is for an
         installed app, which can sit open for days without one. */
      setInterval(check, 5 * 60 * 1000);
    })
    .catch((err: unknown) => {
      console.error("service worker registration failed:", err);
    });

  if (sw.controller) askVersion();
})();
