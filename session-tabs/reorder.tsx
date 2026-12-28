// Dragging a session among its project's, in the tabs or in the sidebar, or a project among those beside it: the
// browser's own drag of their links, so a drag opens nothing, and Pi's drop of a sidebar row into a message works as before. A line shows where it lands.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { createPortal } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Places } from "./places.ts";
import styles from "./web.module.css";

type Moves = Pick<Places, "movableWith" | "move">;
/** A session's or a project's element under the pointer: its id, and the box it is drawn in. */
type Item = { readonly place: WorkspaceId; readonly box: Element };
/** The element `target` belongs to: one of `among` if it is in one, else the closest. */
type ItemAt = (target: Element, among?: readonly WorkspaceId[]) => Item | undefined;
type Drop = { readonly side: "before" | "after"; readonly other: WorkspaceId; readonly line: DOMRect };

/**
 * Lets the sessions and projects inside `area` be reordered along `axis`; `itemAt` finds the one an element belongs to. Answers the
 * line to draw. Listens on the element itself: React's events would come from the menus drawn elsewhere too.
 */
export function useReorder(area: HTMLElement | null, axis: "x" | "y", itemAt: ItemAt, moves: Moves): ReactNode {
	const [line, setLine] = useState<DOMRect>();
	const latest = useRef({ itemAt, moves });
	useEffect(() => {
		latest.current = { itemAt, moves };
	});
	useEffect(() => {
		if (area === null) return;
		let dragged: WorkspaceId | undefined;
		let drop: Drop | undefined;
		const aim = (next: Drop | undefined) => {
			drop = next;
			setLine(next?.line);
		};
		let faded: Element | undefined;
		const found = (event: DragEvent, among?: readonly WorkspaceId[]) =>
			event.target instanceof Element ? latest.current.itemAt(event.target, among) : undefined;
		const start = (event: DragEvent) => {
			const item = found(event);
			dragged = item && latest.current.moves.movableWith(item.place) ? item.place : undefined;
			if (item === undefined || dragged === undefined) return;
			faded = item.box;
			// Once the browser took its picture of what is dragged.
			requestAnimationFrame(() => faded?.setAttribute("data-dragged", ""));
		};
		const over = (event: DragEvent) => {
			if (dragged === undefined || event.dataTransfer === null) return;
			const among = latest.current.moves.movableWith(dragged) ?? [];
			const item = found(event, among);
			// Between two items the last aim holds; over one it can't stand beside there is none.
			if (item !== undefined) aim(among.includes(item.place) ? dropBeside(item, axis, event) : undefined);
			if (drop === undefined) return;
			event.preventDefault();
			event.dataTransfer.dropEffect = event.dataTransfer.effectAllowed === "copy" ? "copy" : "move";
		};
		const leave = (event: DragEvent) => {
			if (!(event.relatedTarget instanceof Node && area.contains(event.relatedTarget))) aim(undefined);
		};
		const end = () => {
			dragged = undefined;
			faded?.removeAttribute("data-dragged");
			faded = undefined;
			aim(undefined);
		};
		const dropped = (event: DragEvent) => {
			if (dragged === undefined || drop === undefined) return;
			event.preventDefault();
			latest.current.moves.move(dragged, drop.side, drop.other);
			end();
		};
		area.addEventListener("dragstart", start);
		area.addEventListener("dragover", over);
		area.addEventListener("dragleave", leave);
		area.addEventListener("drop", dropped);
		area.addEventListener("dragend", end);
		return () => {
			faded?.removeAttribute("data-dragged");
			area.removeEventListener("dragstart", start);
			area.removeEventListener("dragover", over);
			area.removeEventListener("dragleave", leave);
			area.removeEventListener("drop", dropped);
			area.removeEventListener("dragend", end);
		};
	}, [area, axis]);
	if (line === undefined) return null;
	const { left, top, width, height } = line;
	return createPortal(
		<div className={styles.dropLine} data-session-drop="" style={{ left, top, width, height }} />,
		document.body,
	);
}

const LINE_PX = 2;

function dropBeside({ place, box }: Item, axis: "x" | "y", { clientX, clientY }: DragEvent): Drop {
	const { left, top, right, bottom, width, height } = box.getBoundingClientRect();
	const after = axis === "x" ? clientX > left + width / 2 : clientY > top + height / 2;
	const line =
		axis === "x"
			? new DOMRect((after ? right : left) - LINE_PX / 2, top, LINE_PX, height)
			: new DOMRect(left, (after ? bottom : top) - LINE_PX / 2, width, LINE_PX);
	return { side: after ? "after" : "before", other: place, line };
}
