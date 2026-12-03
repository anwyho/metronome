import { h } from "../../vendor/preact.module.js";
import type { InstallGuide } from "../../metronome/install.js";

/* The install-help contract (metronome/install.ts): a
   button named "Install app" opens a dialog titled with the guide's title,
   listing its steps, with a "Close" button. The steps come from
   metronome/install.ts, so they match the platform this page is running on. */
export function InstallHint({
  guide,
  onDismiss,
}: {
  guide: InstallGuide;
  onDismiss: () => void;
}) {
  const dialog = () =>
    document.querySelector<HTMLDialogElement>("dialog.install-dialog");

  return (
    <div class="install">
      <span>Keep it on your home screen. It works offline.</span>
      <button
        type="button"
        class="install-open"
        aria-haspopup="dialog"
        onClick={() => dialog()?.showModal()}
      >
        Install app
      </button>
      <button
        type="button"
        class="install-dismiss"
        aria-label="Dismiss"
        onClick={onDismiss}
      >
        ×
      </button>
      <dialog class="install-dialog" aria-labelledby="install-title">
        <h2 id="install-title">{guide.title}</h2>
        <ol>
          {guide.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <div class="install-actions">
          <button type="button" onClick={() => dialog()?.close()}>
            Close
          </button>
        </div>
      </dialog>
    </div>
  );
}
