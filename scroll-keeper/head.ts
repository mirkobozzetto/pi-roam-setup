// Runs in the page's head, before Pi's own scripts. Pi's transcript asks once, as it loads, whether the browser keeps
// the reader's row when rows come above it. WebKit 27 says yes, then stops doing so for good after one change of the
// page inside a scroll event: the reader is thrown to the top. Answered no, Pi takes the way it has for older Safaris.

/** Only that question, and only in WebKit, told by a font it alone has, as Pi tells it. */
export const HEAD_SCRIPT = `(() => {
	if (typeof CSS === "undefined" || !CSS.supports("font", "-apple-system-body")) return;
	const supports = CSS.supports.bind(CSS);
	CSS.supports = (...asked) => asked[0] !== "overflow-anchor" && supports(...asked);
})();`;
