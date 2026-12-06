const MOTION_INIT_SCRIPT = `
(function () {
  var root = document.documentElement;
  try {
    var paused = window.localStorage.getItem("vimbral-motion-paused") === "true";
    if (paused) root.setAttribute("data-motion-paused", "true");
    else root.removeAttribute("data-motion-paused");
  } catch (e) {}
  root.setAttribute("data-motion-ready", "true");
})();
`

export function MotionScript({ nonce }: { nonce?: string }) {
  return (
    <script
      id="motion-init"
      nonce={nonce}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: MOTION_INIT_SCRIPT }}
    />
  )
}
