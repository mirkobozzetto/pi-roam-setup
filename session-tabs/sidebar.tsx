// The sidebar's sessions as the tabs show them: their account's logo before the name, a project's in the tabs' order, and
// a drag to reorder them and the projects, a dot on the logo of one that asks something, and a globe or a lock beside that of one on a local model. A project
// with no other sessions has a chip for its folder. All of it is here: without `sidebar(host, self)` in web.tsx, the
// sidebar is Pi's own.
//
// Pi's list is wrapped in place (`wrap.ts`) and drawn by Pi, over a model whose two answers change: how a session's row
// starts, and the order of a level's sessions and places. Whatever is not shaped as in 1.12 leaves Pi's list as it is.

import {
	contribute,
	type FacetHost,
	type FacetSelf,
	type PiRoamPrincipal,
	type RolePlaceRow,
	type WorkspaceId,
	type Writable,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace, messages as sessionsMessages } from "@earendil-works/pi-roam/v1/sessions";
import {
	Components,
	LockIcon,
	MemoryIcon,
	PublicIcon,
	pageHold,
	useMessages,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { type RailModel, type RailRow, RailView } from "@earendil-works/pi-roam/v1/web/coding";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComponentType, createContext, type ReactNode, use, useLayoutEffect, useMemo, useState } from "react";
import { AccountLogo, isLocal, type Privacy, useAccount, usePrivacy, useProviders } from "./account.tsx";
import { useAsking } from "./asks.ts";
import { messages } from "./messages.ts";
import { usePlaces } from "./places.ts";
import { sessionTabsPlugin } from "./plugin.ts";
import { useReorder } from "./reorder.tsx";
import { SidebarStays } from "./sidebar-keys.tsx";
import styles from "./web.module.css";
import { wrapIn } from "./wrap.ts";

/** The sessions that wait for an answer, read once for all the rows. */
const Asking = createContext<ReadonlySet<WorkspaceId>>(new Set());

type RailProps = { readonly model: RailModel };

export function sidebar(host: FacetHost<PiRoamPrincipal>, self: FacetSelf): void {
	// This plugin's own components: always none. A new empty list makes the registry's value anew, so a sidebar drawn
	// before the wrap draws again.
	let entries: Writable<readonly never[]> | undefined;
	contribute(host, sessionTabsPlugin.id("redraw"), (object) => {
		entries = object.writable<readonly never[]>([]);
		object.contribute(Components, entries);
	});
	const redraw = () => {
		try {
			entries?.set([]);
		} catch {
			// Its object ended: its entries left the registry, whose readers drew again for that.
		}
	};
	pageHold(self, function SidebarHold() {
		const entry = useRegistry(Components)?.get(RailView.name)?.value;
		useLayoutEffect(() => {
			const undo = wrapIn<(props: RailProps) => unknown>(entry, "component", (builtIn, holds) => {
				const BuiltIn = builtIn as ComponentType<RailProps>;
				return (props) =>
					holds() && isKnown(props.model) ? <Arranged {...props} BuiltIn={BuiltIn} /> : <BuiltIn {...props} />;
			});
			if (undo === undefined) return;
			redraw();
			return () => {
				undo();
				redraw();
			};
		}, [entry]);
		return null;
	});
}

function isKnown(model: Partial<RailModel> | undefined): model is RailModel {
	return (
		typeof model?.level === "function" &&
		typeof model.look === "function" &&
		Object.getPrototypeOf(model) === Object.prototype
	);
}

/** Pi's own list over the changed model, in an element of no box that hears its drags. */
function Arranged({ model, BuiltIn }: RailProps & { readonly BuiltIn: ComponentType<RailProps> }) {
	const { projects, sessionsOf, placesIn, movableWith, move } = usePlaces();
	const asking = useAsking();
	const [area, setArea] = useState<HTMLElement | null>(null);
	const [local, setLocal] = useState<ReadonlySet<WorkspaceId>>(new Set());
	const arranged = useMemo((): RailModel => {
		const rankOf = new Map<WorkspaceId, number>();
		for (const project of projects)
			for (const [rank, { workspace }] of sessionsOf(project).entries()) rankOf.set(workspace, rank);
		return {
			...model,
			level: (held) => {
				const level = model.level(held);
				if (!Array.isArray(level?.sessions) || !Array.isArray(level.places)) return level;
				const inside = placesIn(level.workspace);
				const placeOf = ({ workspace }: RailRow) =>
					inside.includes(workspace) ? inside.indexOf(workspace) : inside.length;
				const places = level.places.toSorted((a, b) => placeOf(a) - placeOf(b));
				if (!projects.some((each) => each.workspace === level.workspace)) return { ...level, places };
				const rank = (row: RailRow) => rankOf.get(row.workspace) ?? Number.MAX_SAFE_INTEGER;
				return { ...level, places, sessions: level.sessions.toSorted((a, b) => rank(a) - rank(b)) };
			},
			look: (row) => {
				const look = model.look(row);
				if (local.has(row.workspace) && row.kind === "workspace")
					return { ...look, icon: { kind: "kind", component: Chip } };
				if (!isSession(row)) return look;
				// Its fold, where it has one, keeps its place: the logo at rest, the chevron on hover, as a project's icon.
				return {
					...look,
					lead: look.lead === "disclosure" ? "fold" : "icon",
					icon: { kind: "row", component: SessionLogo },
				};
			},
		};
	}, [model, projects, sessionsOf, placesIn, local]);
	const sessionsUnder = ({ workspace }: RolePlaceRow) =>
		projects.filter(({ path }) => path.some((step) => step.workspace === workspace)).flatMap(sessionsOf);
	const itemAt = (target: Element, among?: readonly WorkspaceId[]) => {
		const item = rowAt(target, among);
		// A project goes with all that is in it: a line lands under its last row, not under its name.
		const whole = projects.some((each) => each.workspace === item?.place) ? item?.box.closest("li") : undefined;
		return item && { ...item, box: whole ?? item.box };
	};
	const line = useReorder(area, "y", itemAt, { movableWith, move });
	useHandles(projects.filter(({ workspace }) => (movableWith(workspace)?.length ?? 0) > 1));
	return (
		<div className={styles.sidebar} ref={setArea}>
			<SidebarStays />
			<Asking value={asking}>
				<BuiltIn model={arranged} />
			</Asking>
			{projects.map((project) => (
				<IfAllLocal key={project.workspace} sessions={sessionsUnder(project)}>
					<LocalProject project={project.workspace} setLocal={setLocal} />
				</IfAllLocal>
			))}
			{line}
		</div>
	);
}

function isSession(row: RailRow): boolean {
	return row.kind === "workspace" && row.workspaceKind === SessionWorkspace.name && row.presence.kind === "present";
}

/** The row `target` is in: the closest one of `among`, else the closest at all. */
function rowAt(target: Element, among: readonly WorkspaceId[] = []) {
	const first = rowOf(target.closest("li"));
	for (let row = first; row !== undefined; row = rowOf(row.item.parentElement?.closest("li")))
		if (among.includes(row.place)) return row;
	return first;
}

function rowOf(item: Element | null | undefined) {
	const link = item?.querySelector<HTMLElement>("[data-coding-row]");
	const place = link?.dataset.codingRow as WorkspaceId | undefined;
	return item && link && place ? { place, box: link.parentElement ?? link, item } : undefined;
}

/**
 * Turns on the handle of the projects that can be moved (`--handle` in web.module.css): drawn on Pi's own link, which is
 * what the browser drags. A rule of its own, as a row comes and goes with its level; a sheet made here, as the page
 * refuses a `<style>`.
 */
function useHandles(projects: readonly RolePlaceRow[]): void {
	const links = projects.map(({ workspace }) => `[data-coding-row="${CSS.escape(workspace)}"]`).join();
	useLayoutEffect(() => {
		if (links === "") return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(`${links} { --handle: ""; }`);
		document.adoptedStyleSheets.push(sheet);
		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((each) => each !== sheet);
		};
	}, [links]);
}

const Chip = () => <MemoryIcon data-local-project="" />;

/** `children` where there are sessions, all on local models: asked one at a time, the first that isn't ends it. */
function IfAllLocal({
	sessions: [first, ...others],
	children,
}: {
	readonly sessions: readonly RolePlaceRow[];
	readonly children: ReactNode;
}) {
	return first === undefined ? null : (
		<IfLocal key={first.workspace} session={first}>
			{others.length === 0 ? children : <IfAllLocal sessions={others}>{children}</IfAllLocal>}
		</IfLocal>
	);
}

function IfLocal({ session, children }: { readonly session: RolePlaceRow; readonly children: ReactNode }) {
	const place = session.path.at(-2)?.workspace ?? session.workspace;
	return isLocal(useAccount(session.workspace, useProviders(place)).account) ? children : null;
}

/** Says, while drawn, that `project` has local sessions only: its row's icon is chosen above, where Pi asks for it. */
function LocalProject({
	project,
	setLocal,
}: {
	readonly project: WorkspaceId;
	readonly setLocal: (change: (now: ReadonlySet<WorkspaceId>) => ReadonlySet<WorkspaceId>) => void;
}) {
	useLayoutEffect(() => {
		setLocal((now) => new Set(now).add(project));
		return () => setLocal((now) => new Set([...now].filter((each) => each !== project)));
	}, [project, setLocal]);
	return null;
}

/** A globe or a lock beside the logo, and the word on the whole line, which is Pi's: its column grows by it and its title
 * says it. On the element itself, so that no `:has()` looks for it. */
function LineMark({ privacy }: { readonly privacy: Privacy }) {
	const { t } = useMessages(messages);
	const words = t(privacy);
	const [at, setAt] = useState<HTMLElement | null>(null);
	useLayoutEffect(() => {
		const line = at === null ? undefined : rowAt(at)?.box;
		if (!(line instanceof HTMLElement)) return;
		line.dataset.privacy = privacy;
		line.title = words;
		return () => {
			delete line.dataset.privacy;
			line.removeAttribute("title");
		};
	}, [at, privacy, words]);
	return (
		<span aria-hidden="true" className={styles.privacy} data-sidebar-privacy={privacy} ref={setAt}>
			{privacy === "private" ? <LockIcon /> : <PublicIcon />}
		</span>
	);
}

function SessionLogo({ row }: { readonly row: RailRow }) {
	const place = row.path.at(-2) ?? row.workspace;
	const { account } = useAccount(row.workspace, useProviders(place));
	const { t } = useMessages(messages);
	const { t: say } = useMessages(sessionsMessages);
	const asks = use(Asking).has(row.workspace);
	const privacy = usePrivacy(row.workspace, account);
	const presence = row.kind === "workspace" && row.workspaceKind === SessionWorkspace.name ? row.presence : undefined;
	const working = presence !== undefined && presence.kind === "present" && markOf(presence) === "working";
	const logo = <AccountLogo account={account} />;
	const [marked, setMarked] = useState<HTMLElement | null>(null);
	// Told on the line itself, as its privacy is: with a ring, Pi's own mark at its end says nothing more.
	const ringed = working && account !== undefined;
	useLayoutEffect(() => {
		const line = marked === null || !ringed ? undefined : rowAt(marked)?.box;
		if (!(line instanceof HTMLElement)) return;
		line.dataset.ring = "";
		return () => {
			delete line.dataset.ring;
		};
	}, [marked, ringed]);
	return (
		<>
			{asks || working ? (
				<span
					aria-label={asks ? t("asks") : say("markWorking")}
					className={[styles.marked, asks && styles.asking, working && styles.busy].filter(Boolean).join(" ")}
					data-sidebar-asks={asks ? row.workspace : undefined}
					data-sidebar-working={working ? row.workspace : undefined}
					ref={setMarked}
					role="img"
				>
					{logo}
				</span>
			) : (
				logo
			)}
			{privacy === undefined ? null : <LineMark privacy={privacy} />}
		</>
	);
}
