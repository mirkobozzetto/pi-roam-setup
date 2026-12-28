// A widget lives in a frame of another origin: while it has the focus, the page hears neither its clicks nor its keys.
// Pi's own bridge in that frame runs code the page posts to it; this code passes the pane keys on.

/** The channel of the keys, apart from Pi's. */
export const KEYS_CHANNEL = "mirko.zones";

/** A key as it leaves the frame; a widget may post anything, so each field is checked. */
export type FrameKey = Pick<KeyboardEventInit, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/**
 * The keys taken from a widget: Ctrl+Space, Ctrl+Tab, and with Cmd those of panes, tabs and the menu; not those of editing. Run in
 * the page and, by its source, in the frame: it reads nothing but `key`.
 */
export const isTaken = (key: FrameKey) => {
	if (key.ctrlKey && (key.code === "Space" || key.code === "Tab")) return true;
	if (!key.metaKey) return false;
	const arrow = key.key?.startsWith("Arrow") === true;
	if (key.altKey) return arrow;
	if (key.shiftKey) return arrow || key.key === "Enter" || key.code === "KeyT";
	return ["w", "b", "k"].includes(key.key?.toLowerCase() ?? "");
};

const FORWARDER = `(() => {
	if (globalThis.__zonesKeys) return;
	globalThis.__zonesKeys = true;
	const isTaken = ${isTaken};
	const field = (e) => e instanceof Element && e.closest("input, textarea, select, [contenteditable]") !== null;
	addEventListener("keydown", (e) => {
		const selects = e.shiftKey && e.key.startsWith("Arrow") && field(e.target);
		if (selects || !isTaken(e)) return;
		e.preventDefault();
		e.stopImmediatePropagation();
		const { key, code, metaKey, ctrlKey, altKey, shiftKey } = e;
		parent.postMessage({ channel: ${JSON.stringify(KEYS_CHANNEL)}, key, code, metaKey, ctrlKey, altKey, shiftKey }, "*");
	}, true);
})();`;

/** Has the widget in `frame` pass its pane keys on, once; a frame that is no widget ignores it. */
export function passKeys(frame: HTMLIFrameElement): void {
	frame.contentWindow?.postMessage(
		{ channel: "pi.html-widgets", kind: "run", id: KEYS_CHANNEL, code: FORWARDER },
		"*",
	);
}

/** The key `data` tells, if it is one of ours. */
export function keyOf(data: unknown): FrameKey | undefined {
	if (typeof data !== "object" || data === null || !("channel" in data) || data.channel !== KEYS_CHANNEL) return;
	const { key, code, metaKey, ctrlKey, altKey, shiftKey } = data as Record<string, unknown>;
	if (typeof key !== "string" || typeof code !== "string") return;
	const read = {
		key,
		code,
		metaKey: metaKey === true,
		ctrlKey: ctrlKey === true,
		altKey: altKey === true,
		shiftKey: shiftKey === true,
	};
	return isTaken(read) ? read : undefined;
}
