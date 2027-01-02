// The picker: a field and the folders it finds, in the look of Pi's command menu, whose dialog this is too. Enter opens
// what is marked as the list stands for the text typed: pressed before that text was answered, it waits for it.

import { IconButton, KeyboardKey, SearchDialog } from "@earendil-works/elanor-react";
import { arr, PI_WORKSPACE, str, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	type Command,
	ErrorLine,
	FolderIcon,
	type PlainAccess,
	plugin,
	slotOf,
	useAction,
	useCommandKeys,
	useHost,
	useKeyMatch,
	useLinks,
	useMessages,
	usePageSlot,
	useRolePlaces,
} from "@earendil-works/pi-roam/v1/web";
import { CommandScopeProvider, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ComponentProps, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useFound } from "./found.ts";
import { StarIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import type { Folders, Problem } from "./own.ts";
import { nameOf, shownPath, typedPath } from "./paths.ts";
import { projectPickerPlugin } from "./plugin.ts";
import { LastSession, makeProject, makeSession, projectsIn, returnTo } from "./projects.ts";
import styles from "./web.module.css";

/** The picker's own key, which its field listens for. */
export const FavoriteKey: Command = {
	id: projectPickerPlugin.id("favorite"),
	title: messages.message("favorite"),
	keys: ["mod+d"],
};

const web = plugin("mirko.project-picker");
const Paths = { initial: [] as readonly string[], stored: { version: 1, schema: arr(str({ max: 4096 })) } };
const Favorites = web.pageSlot<readonly string[]>("favorites", Paths);
const Recent = web.pageSlot<readonly string[]>("recent", Paths);
const MOST_RECENT = 12;

const EVERY_PLACE = {};
const NO_ROWS: readonly never[] = [];

/** What was made here and the page's list of places doesn't have yet: a project, and its session once there is one. */
export type Made = Map<WorkspaceId, WorkspaceId | undefined>;

type Row = { readonly path: string; readonly group: "favorites" | "recent" | "folders" | undefined };
/** Enter or Tab was pressed on `path`, or before the text was answered: then it is for the first folder that comes. */
type Asked = { readonly to: "open" | "go in"; readonly path: string | undefined };

export function Picker({
	folders,
	home,
	made,
	close,
}: {
	readonly folders: PlainAccess<typeof Folders>;
	readonly home: string;
	readonly made: Made;
	readonly close: () => void;
}) {
	const { t } = useMessages(messages);
	const host = useHost();
	const links = useLinks();
	const scope = useOverlayCommandScope();
	const action = useAction();
	const isFavoriteKey = useKeyMatch(FavoriteKey);
	const favoriteKeys = useCommandKeys(FavoriteKey);
	const field = useRef<HTMLInputElement>(null);
	const [text, setText] = useState("");
	const [still, setStill] = useState(false);
	const [asked, setAsked] = useState<Asked>();
	const [opening, setOpening] = useState<string>();
	const [trouble, setTrouble] = useState<string>();
	const [favorites, setFavorites] = usePageSlot(Favorites);
	const [recent, setRecent] = usePageSlot(Recent);
	// The groups as they were before a star was pressed: a row that moved would leave another one marked.
	const [before, setBefore] = useState<readonly string[]>();
	const places = useRolePlaces(PI_WORKSPACE, EVERY_PLACE);
	const { found, fresh, error } = useFound(folders, text, [...favorites, ...recent], still);

	const rows: readonly Row[] =
		text.trim() === ""
			? grouped(before ?? favorites, recent, fresh ? found.folders : NO_ROWS)
			: found.folders.map((path) => ({ path, group: undefined }));
	const say = (problem: Problem, path: string) => t(problem, shownPath(path, home));

	const open = async (path: string) => {
		const all = places.kind === "ready" ? places.rows : NO_ROWS;
		for (const [project, session] of made)
			if (all.some(({ workspace }) => workspace === (session ?? project))) made.delete(project);
		setOpening(nameOf(path) || path);
		const answer = await action.run(async (context) => {
			const placed = await folders.place({ path, projects: [...projectsIn(all), ...made.keys()] }, context);
			if (placed.kind === "problem") return { trouble: say(placed.problem, path) };
			const { folder } = placed;
			const name = nameOf(folder) || folder;
			const project = placed.project ?? (await makeProject(host, name, folder, context));
			if (project === undefined) return { trouble: t("notAllowed") };
			if (placed.project === null) made.set(project, undefined);
			let session = returnTo(all, project, slotOf(host, LastSession, project).read()) ?? made.get(project);
			if (session === undefined) {
				session = await makeSession(host, project, t("mainSession", name), context);
				if (session !== undefined) made.set(project, session);
			}
			setRecent((now) => [folder, ...now.filter((each) => each !== folder)].slice(0, MOST_RECENT));
			return { workspace: session ?? project };
		});
		setOpening(undefined);
		// Closed meanwhile: the person went on with something else.
		if (answer.kind === "busy" || field.current === null) return;
		if (answer.kind === "failed") return setTrouble(answer.error);
		if (answer.value.workspace === undefined) return setTrouble(answer.value.trouble);
		// The message field of the session takes the focus as it comes, from nobody who is writing.
		field.current.blur();
		links.open({ kind: "workspace", workspace: answer.value.workspace });
	};

	const settled = fresh && !(found.looking && rows.length === 0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: what was asked runs once, when all it needs is there.
	useEffect(() => {
		if (asked === undefined || (asked.to === "open" && places.kind === "loading")) return;
		const path = asked.path ?? (settled ? rows[0]?.path : undefined);
		if (path === undefined && !settled) return;
		setAsked(undefined);
		if (asked.to === "go in") path !== undefined && goIn(path);
		else if (places.kind === "loading") return;
		else if (places.kind !== "ready") setTrouble(places.kind === "failed" ? places.error : t("notAllowed"));
		else if (path !== undefined) void open(path);
	}, [asked, settled, places]);

	// The list marks its first row at a key typed, not when the folders come after it: then the pointer's own move does.
	// biome-ignore lint/correctness/useExhaustiveDependencies: looked at again with each answer.
	useEffect(() => {
		const input = field.current;
		if (input === null || rows.length === 0 || markedIn(input) !== undefined) return;
		const first = input.closest(`[data-project-picker]`)?.querySelector("[data-path]");
		first?.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
	}, [found, fresh, rows.length]);

	const ask = (to: Asked["to"], path: string | undefined) => {
		if (opening !== undefined) return;
		setTrouble(undefined);
		setAsked({ to, path });
	};
	const typed = (next: string) => {
		setText(next);
		setStill(false);
		setAsked(undefined);
		setTrouble(undefined);
		setBefore(undefined);
	};
	const goIn = (path: string) => {
		// The folder whose folders already show leads to the first of them.
		const into = text.trim().endsWith("/") && path === typedPath(text, home) ? rows[1]?.path : path;
		if (into !== undefined) typeIn(field.current, into === "/" ? "/" : `${shownPath(into, home)}/`);
	};
	const star = (path: string) => {
		setBefore((now) => now ?? favorites);
		setFavorites((now) => (now.includes(path) ? now.filter((each) => each !== path) : [...now, path]));
	};
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement> & { preventBaseUIHandler(): void }) => {
		if (event.nativeEvent.isComposing) return;
		// The list marks its first row a moment after it shows.
		const marked = fresh || text.trim() === "" ? (markedIn(event.currentTarget) ?? rows[0]?.path) : undefined;
		if (event.key === "Enter") {
			event.preventBaseUIHandler();
			ask("open", marked);
		} else if (event.key === "Tab" && !event.shiftKey) ask("go in", marked);
		else if (isFavoriteKey(event.nativeEvent)) {
			if (marked !== undefined) star(marked);
		} else {
			if (event.key === "ArrowDown" || event.key === "ArrowUp") setStill(true);
			return;
		}
		event.preventDefault();
	};

	const wrong = trouble ?? error ?? (fresh && found.problem !== null ? say(found.problem, text.trim()) : undefined);
	let group: Row["group"];
	return (
		<SearchDialog.Root onOpenChange={(now) => now || close()} open>
			<SearchDialog.Popup
				aria-label={t("open")}
				className={styles.popup}
				data-project-picker=""
				onValueChange={typed}
				ref={scope.ref}
				value={text}
			>
				<CommandScopeProvider scope={scope}>
					<SearchDialog.Form onSubmit={(event) => event.preventDefault()}>
						<SearchDialog.Input
							aria-label={t("search")}
							onKeyDown={onKeyDown}
							placeholder={t("search")}
							ref={field}
						/>
						<SearchDialog.Close aria-label={t("close")} />
					</SearchDialog.Form>
					<SearchDialog.Results>
						{opening !== undefined || wrong !== undefined ? (
							<div className={styles.line} data-project-picker-says="">
								{opening === undefined ? <ErrorLine text={wrong} /> : t("opening", opening)}
							</div>
						) : null}
						<SearchDialog.List aria-label={t("folders")}>
							{rows.map((row) => {
								const heading = row.group === group ? undefined : row.group;
								group = row.group;
								const shown = shownPath(row.path, home);
								const name = nameOf(shown) || shown;
								const kept = favorites.includes(row.path);
								return (
									<div className={styles.item} key={row.path}>
										{heading === undefined ? null : <div className={styles.heading}>{t(heading)}</div>}
										<SearchDialog.Result
											className={styles.row}
											data-folder={shown}
											data-path={row.path}
											href=""
											nativeButton
											onClick={(event) => {
												event.preventDefault();
												ask("open", row.path);
											}}
											render={renderButton}
											value={row.path}
										>
											<span aria-hidden="true" className={styles.icon}>
												<FolderIcon />
											</span>
											<span className={styles.name}>{name}</span>
											<span className={styles.parent}>{shown.slice(0, -name.length - 1)}</span>
										</SearchDialog.Result>
										<span className={styles.buttons}>
											<IconButton
												aria-label={t(kept ? "unkeep" : "keep", name)}
												aria-pressed={kept}
												className={styles.star}
												density="compact"
												hierarchy="tertiary"
												onClick={() => star(row.path)}
												onMouseDown={keepFocus}
												tabIndex={-1}
											>
												<StarIcon full={kept} />
											</IconButton>
											<IconButton
												aria-label={t("enter", name)}
												density="compact"
												hierarchy="tertiary"
												onClick={() => goIn(row.path)}
												onMouseDown={keepFocus}
												tabIndex={-1}
											>
												<ChevronRightIcon />
											</IconButton>
										</span>
									</div>
								);
							})}
						</SearchDialog.List>
						{rows.length === 0 && wrong === undefined ? (
							<SearchDialog.Message>{t(settled ? "nothing" : "looking")}</SearchDialog.Message>
						) : null}
						<SearchDialog.Status>{settled ? t("count", rows.length) : null}</SearchDialog.Status>
					</SearchDialog.Results>
					<SearchDialog.Footer>
						<Hint keys="↵">{t("hintOpen")}</Hint>
						<Hint keys="⇥">{t("hintEnter")}</Hint>
						{favoriteKeys === null ? null : <Hint keys={favoriteKeys}>{t("hintFavorite")}</Hint>}
					</SearchDialog.Footer>
				</CommandScopeProvider>
			</SearchDialog.Popup>
		</SearchDialog.Root>
	);
}

/** Each folder once, in the first group that has it. */
function grouped(favorites: readonly string[], recent: readonly string[], usual: readonly string[]): readonly Row[] {
	const seen = new Set<string>();
	const rows = (group: Row["group"], paths: readonly string[]) =>
		paths.flatMap((path) => {
			if (seen.has(path)) return [];
			seen.add(path);
			return [{ path, group }];
		});
	return [...rows("favorites", favorites), ...rows("recent", recent), ...rows("folders", usual)];
}

/** The folder of the marked row, which the field names for screen readers. */
function markedIn(field: HTMLInputElement): string | undefined {
	const id = field.getAttribute("aria-activedescendant");
	return id === null ? undefined : document.getElementById(id)?.dataset.path;
}

/** Puts `text` in the field as if typed: only then does the list mark its first row again. */
function typeIn(field: HTMLInputElement | null, text: string): void {
	if (field === null) return;
	Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(field, text);
	field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
	field.focus();
}

const keepFocus = (event: { preventDefault(): void }) => event.preventDefault();

/** A result is a link by default; a folder has no address. */
function renderButton({ href: _href, ...props }: ComponentProps<"button"> & { readonly href?: string }) {
	return <button type="button" {...props} />;
}

function Hint({ keys, children }: { readonly keys: string; readonly children: ReactNode }) {
	return (
		<SearchDialog.Hint>
			<KeyboardKey>{keys}</KeyboardKey> {children}
		</SearchDialog.Hint>
	);
}
