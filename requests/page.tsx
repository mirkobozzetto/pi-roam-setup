// The page of all that waits, the same from every project: the questions, what only the person can do, what is waited
// for, and the scripts at work. A line that is settled says so, then leaves by itself.

import { Button, Checkbox, Link } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	ErrorLine,
	useLinks,
	useMessages,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { TitledPage } from "@earendil-works/pi-roam/v1/web/things";
import { type ReactNode, useId, useState } from "react";
import { type DeskHold, useDesk } from "./desk-hold.ts";
import { ChecklistIcon } from "./icon.tsx";
import { endWords, messages } from "./messages.ts";
import { agoWords, daysTo, timeOf, useNow } from "./now.ts";
import { type Place, useOpenRequests, usePlaces } from "./open-requests.ts";
import type { ScriptRow, TodoRow, WaitRow } from "./own.ts";
import { QuestionRows } from "./questions.tsx";
import styles from "./web.module.css";

type Places = ReadonlyMap<WorkspaceId, Place> | undefined;

export function Requests({ workspace }: WorkspaceViewProps) {
	const { t, locale } = useMessages(messages);
	const places = usePlaces();
	const open = useOpenRequests(places);
	const desk = useDesk();
	const { shown } = desk;
	const now = useNow(30_000);
	return (
		<div className={styles.page} data-requests={workspace}>
			<TitledPage Icon={ChecklistIcon} subtitle={t("subtitle")} title={t("requests")}>
				<div className={styles.lists}>
					{shown?.trouble ? <ErrorLine text={t("trouble", shown.trouble)} /> : null}
					{desk.failed ? <ErrorLine text={t("failed")} /> : null}
					<List
						count={open.kind === "ready" ? open.rows.length : 0}
						mark="questions"
						mine
						title={t("questions")}
						words={t("questionsAre")}
					>
						{open.kind === "ready" ? (
							<QuestionRows places={places} project={workspace} rows={open.rows} />
						) : open.kind === "failed" ? (
							<li className={styles.none}>
								<ErrorLine text={open.error} />
							</li>
						) : null}
					</List>
					{shown === undefined ? null : (
						<>
							<List
								count={shown.todo.filter(({ done }) => !done).length}
								mark="todo"
								mine
								title={t("todo")}
								words={t("todoIs")}
							>
								{shown.todo.length === 0 ? <li className={styles.none}>{t("nothingToDo")}</li> : null}
								{shown.todo.map((row) => (
									<Todo key={row.line} onTick={desk.tick} places={places} row={row} tickets={shown.tickets} />
								))}
							</List>
							<List
								count={shown.waiting.length}
								end={
									shown.looked === null ? null : (
										<p className={styles.looked}>{t("looked", agoWords(shown.looked, now, locale))}</p>
									)
								}
								mark="waiting"
								title={t("waiting")}
								words={t("waitingIs")}
							>
								<Waiting now={now} rows={shown.waiting} tickets={shown.tickets} />
							</List>
							<List
								count={shown.scripts.filter(({ end }) => end === null).length}
								mark="scripts"
								title={t("scripts")}
								words={t("scriptsAre")}
							>
								{shown.scripts.length === 0 ? <li className={styles.none}>{t("noScript")}</li> : null}
								{shown.scripts.map((row) => (
									<Script key={row.script} onStop={desk.stop} places={places} row={row} />
								))}
							</List>
						</>
					)}
				</div>
			</TitledPage>
		</div>
	);
}

/** One of the lists: its name, how many lines it has, what they are. `mine`: they wait for the person alone. */
function List({
	mark,
	title,
	words,
	count,
	mine = false,
	end = null,
	children,
}: {
	readonly mark: string;
	readonly title: string;
	readonly words: string;
	readonly count: number;
	readonly mine?: boolean;
	readonly end?: ReactNode;
	readonly children: ReactNode;
}) {
	const { locale } = useMessages(messages);
	const id = useId();
	return (
		<section aria-labelledby={id} data-requests-list={mark}>
			<header className={styles.head}>
				<h3 id={id}>{title}</h3>
				{count === 0 ? null : (
					<span className={mine ? `${styles.count} ${styles.mine}` : styles.count} data-count={count}>
						{count.toLocaleString(locale)}
					</span>
				)}
				<p>{words}</p>
				{end}
			</header>
			<ul className={styles.rows}>{children}</ul>
		</section>
	);
}

function Ticket({ ticket, tickets }: { readonly ticket: string; readonly tickets: string }) {
	if (ticket === "" || tickets === "") return <span className={styles.ticket}>{ticket}</span>;
	return (
		<Link className={styles.ticket} href={`${tickets}${ticket}`} rel="noreferrer" target="_blank" variant="inherit">
			{ticket}
		</Link>
	);
}

function Todo({
	row,
	places,
	tickets,
	onTick,
}: {
	readonly row: TodoRow;
	readonly places: Places;
	readonly tickets: string;
	readonly onTick: DeskHold["tick"];
}) {
	const { t } = useMessages(messages);
	const id = useId();
	const { line, what, why, ticket, tells, done } = row;
	const told = tells === null ? "" : ` ${t("told", places?.get(tells)?.name ?? "")}`;
	return (
		<li className={styles.todo} data-done={done ? "" : undefined} data-todo={line}>
			<div>
				<Checkbox.Root checked={done} id={id} onCheckedChange={(ticked: boolean) => onTick(line, ticked)}>
					<Checkbox.Indicator />
				</Checkbox.Root>
				<label htmlFor={id}>
					<span className={styles.title}>{what}</span>
					<span className={styles.line}>{done ? `${t("done")}${told}` : why}</span>
				</label>
				<Ticket ticket={ticket} tickets={tickets} />
			</div>
		</li>
	);
}

/** Those with someone or a day, then the others, folded. */
function Waiting({
	rows,
	tickets,
	now,
}: {
	readonly rows: readonly WaitRow[];
	readonly tickets: string;
	readonly now: number;
}) {
	const { t, locale } = useMessages(messages);
	const [unfolded, setUnfolded] = useState(false);
	const dated = rows.filter(({ who, on }) => who !== "" || on !== "");
	const others = rows.filter((row) => !dated.includes(row));
	const lines = (each: readonly WaitRow[]) =>
		each.map((row) => <Wait key={row.line} now={now} row={row} tickets={tickets} />);
	return (
		<>
			{rows.length === 0 ? <li className={styles.none}>{t("nothingWaits")}</li> : null}
			{lines(dated)}
			{others.length === 0 ? null : (
				<li className={styles.others} data-unfolded={unfolded ? "" : undefined}>
					<button
						aria-expanded={unfolded}
						data-requests-undated=""
						onClick={() => setUnfolded(!unfolded)}
						type="button"
					>
						<ChevronRightIcon />
						{t("undated")}
						<span className={styles.count}>{others.length.toLocaleString(locale)}</span>
					</button>
					{unfolded ? <ul>{lines(others)}</ul> : null}
				</li>
			)}
		</>
	);
}

function Wait({ row, tickets, now }: { readonly row: WaitRow; readonly tickets: string; readonly now: number }) {
	const { t } = useMessages(messages);
	const { line, what, who, on, at, once, since, ticket, bad } = row;
	const days = on === "" ? undefined : daysTo(on, now);
	const day = days === undefined ? "" : days === 0 ? t("today") : t("day", timeOf(on));
	const time = at === "" ? "" : t("time", timeOf(on, at));
	const when = bad
		? t("badCheck")
		: who !== "" && day !== ""
			? day
			: who === ""
				? time
				: since && t("since", timeOf(since));
	return (
		<li className={styles.wait} data-late={days !== undefined && days <= 0 ? "" : undefined} data-wait={line}>
			<strong>{who || day || once}</strong>
			<span className={styles.title}>{what}</span>
			<span className={styles.when} data-bad={bad ? "" : undefined}>
				{when}
			</span>
			<Ticket ticket={ticket} tickets={tickets} />
		</li>
	);
}

function Script({
	row,
	places,
	onStop,
}: {
	readonly row: ScriptRow;
	readonly places: Places;
	readonly onStop: DeskHold["stop"];
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const now = useNow(1_000);
	const { script, title, session, every, startedAt, minutes, end } = row;
	const name = session === null ? "" : places?.get(session)?.name || t("unnamed");
	const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
	const elapsed = seconds < 60 ? t("seconds", seconds) : t("minutesSeconds", Math.floor(seconds / 60), seconds % 60);
	return (
		<li className={styles.script} data-done={end === null ? undefined : ""} data-script={script}>
			<div>
				<span aria-hidden="true" className={styles.ring} />
				<div>
					<div className={styles.title}>{title}</div>
					<div className={styles.line}>
						{end !== null ? (
							`${endWords(end, t)}${session === null ? "" : ` ${t("told", name)}`}`
						) : (
							<>
								{session === null ? (
									every === 0 ? (
										t("once")
									) : (
										t("every", every)
									)
								) : (
									<Link
										className={styles.from}
										href={links.href({ kind: "workspace", workspace: session })}
										variant="inherit"
									>
										{name}
									</Link>
								)}
								{` · ${t("runs", elapsed, t("minutes", minutes))}`}
							</>
						)}
					</div>
				</div>
				{end === null ? (
					<Button aria-label={t("stopScript", title)} hierarchy="secondary" onClick={() => onStop(script)}>
						{t("stop")}
					</Button>
				) : null}
			</div>
		</li>
	);
}
