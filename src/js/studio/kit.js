/**
 * oem-ui studio kit — Lane C's runtime hook (plumbing only).
 *
 * Registers the studio namespace on the shared runtime object so Lane C's
 * modules have a home to attach to, without a second script or a second
 * global. Loaded with a plain <script src> by StudioPage after the runtime
 * itself, so `window.cliMono` already exists; the guard makes the opposite
 * load order harmless too.
 */
window.cliMono = window.cliMono || {};
window.cliMono.studio = window.cliMono.studio || {};
