// The order of the projects, that of a project's sessions, and which one is its main one: apart from the page, so it can be tested alone.

import { compareNames, type RolePlaceRow, type WorkspaceId } from "@earendil-works/pi-roam/v1";

type Row = Pick<RolePlaceRow, "workspace" | "name">;

/**
 * The main session first, then those of `order` in it, then the oldest first: a row has no date, but the server mints
 * ids in time order (UUIDv7).
 */
export function byOrder(order: readonly WorkspaceId[]) {
	const rank = ({ workspace }: Row) => (order.includes(workspace) ? order.indexOf(workspace) : order.length);
	return (a: Row, b: Row) =>
		Number(isMain(b)) - Number(isMain(a)) || rank(a) - rank(b) || (a.workspace < b.workspace ? -1 : 1);
}

/** Whether a session is its project's main one, by its name's last word ("Garden main", "Jardin principal"). */
export function isMain({ name }: Pick<Row, "name">): boolean {
	return /\b(?:main|principal)\s*$/i.test(name);
}

/** The order a person gave the places inside each place, by its id. */
export type PlaceOrder = Readonly<Record<string, readonly WorkspaceId[]>>;

/**
 * The sidebar's order: at each level the places of `order` in it, then the others by name, a place before those inside
 * it.
 */
export function byPath(order: PlaceOrder) {
	return (a: Pick<RolePlaceRow, "path">, b: Pick<RolePlaceRow, "path">): number => {
		for (const [level, step] of a.path.entries()) {
			const other = b.path[level];
			if (other === undefined) return 1;
			if (step.workspace === other.workspace) continue;
			const given = order[a.path[level - 1]?.workspace ?? ""] ?? [];
			const rank = (id: WorkspaceId) => (given.includes(id) ? given.indexOf(id) : given.length);
			return rank(step.workspace) - rank(other.workspace) || compareNames(step, other);
		}
		return a.path.length - b.path.length;
	};
}
