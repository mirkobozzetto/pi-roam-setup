// The mark of a session at work: Pi's six dots, the head going round clockwise, each dot drawn where it stands.

import type { CSSProperties } from "react";
import styles from "./web.module.css";

/** Clockwise from the top left: the order the head goes in. */
const DOTS = [
	[5, 3.7],
	[10.4, 3.7],
	[10.4, 8],
	[10.4, 12.3],
	[5, 12.3],
	[5, 8],
] as const;

export function WorkingDots() {
	return (
		<svg aria-hidden="true" className={styles.dots} viewBox="0 0 16 16">
			{DOTS.map(([x, y], turn) => (
				<circle cx={x} cy={y} key={`${x} ${y}`} r="1.7" style={{ "--turn": turn } as CSSProperties} />
			))}
		</svg>
	);
}
