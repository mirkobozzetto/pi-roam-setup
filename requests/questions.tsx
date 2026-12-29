// The questions: one line each, one at a time unfolded, with the form Pi draws for it. Its rights, its buttons and its
// sheets are Pi's, and the answer goes to the session as from the conversation. Answered, a line says so for a moment,
// and the next one unfolds.

import { Button, Link } from "@earendil-works/elanor-react";
import { Question, type RequestId, type RequestView, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	CheckIcon,
	ChevronRightIcon,
	RequestCard,
	useComponent,
	useLinks,
	useMessages,
	useMessageText,
	useRequest,
} from "@earendil-works/pi-roam/v1/web";
import { TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { messages } from "./messages.ts";
import { agoWords, useNow } from "./now.ts";
import { focusIn, sendsWithEnter, useOnward, type Where } from "./onward.ts";
import type { Place } from "./open-requests.ts";
import styles from "./web.module.css";

const LEAVES_MS = 2_400;
const NO_SHEET = () => {};

type Places = ReadonlyMap<WorkspaceId, Place> | undefined;

export function QuestionRows({
	rows,
	places,
	project,
}: {
	readonly rows: readonly RequestView[];
	readonly places: Places;
	readonly project: WorkspaceId;
}) {
	const { t } = useMessages(messages);
	const left = useLeft(rows);
	/** The one unfolded by hand; `null`: none, folded by hand. */
	const [chosen, setChosen] = useState<RequestId | null>();
	const [focus, setFocus] = useState<Where>();
	const { sending } = useOnward(
		rows.map(({ request }) => request),
		(request, where, free) => {
			setChosen(request);
			if (free) setFocus(where);
		},
		() => {},
	);
	const unfolded = chosen === null ? undefined : (rows.find(({ request }) => request === chosen) ?? rows[0])?.request;
	const all = [...rows, ...left].sort((a, b) => a.raisedAt - b.raisedAt);
	if (all.length === 0) return <li className={styles.none}>{t("noQuestion")}</li>;
	return all.map((row) =>
		left.includes(row) ? (
			<Settled key={row.request} places={places} row={row} />
		) : (
			<QuestionRow
				focus={focus}
				focused={() => setFocus(undefined)}
				key={row.request}
				onPress={() => {
					const opens = row.request !== unfolded;
					setChosen(opens ? row.request : null);
					setFocus(opens ? "first" : undefined);
				}}
				onSend={() => sending(row.request)}
				places={places}
				project={project}
				row={row}
				unfolded={row.request === unfolded}
			/>
		),
	);
}

/** Those of `rows` that left a moment ago. */
function useLeft(rows: readonly RequestView[]): readonly RequestView[] {
	const [left, setLeft] = useState<readonly RequestView[]>([]);
	const before = useRef(rows);
	const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
	useLayoutEffect(() => {
		const gone = before.current.filter(({ request }) => !rows.some((row) => row.request === request));
		before.current = rows;
		if (gone.length === 0) return;
		setLeft((now) => [...now, ...gone]);
		const timer = setTimeout(() => {
			timers.current.delete(timer);
			setLeft((now) => now.filter((row) => !gone.includes(row)));
		}, LEAVES_MS);
		timers.current.add(timer);
	}, [rows]);
	useEffect(() => () => timers.current.forEach(clearTimeout), []);
	return left.filter(({ request }) => !rows.some((row) => row.request === request));
}

/** The request's entry in its conversation, once it is written there. */
function entryOf({ conversation }: RequestView) {
	if (conversation?.entry === undefined) return undefined;
	const { session, key, entry } = conversation;
	return { session, conversation: key as ConversationKey, entry };
}

function QuestionRow({
	row,
	places,
	project,
	unfolded,
	onPress,
	onSend,
	focus,
	focused,
}: {
	readonly row: RequestView;
	readonly places: Places;
	readonly project: WorkspaceId;
	readonly unfolded: boolean;
	readonly onPress: () => void;
	readonly onSend: () => void;
	/** Unfolded by a press, or as the one before was answered: where in it the focus goes, once. */
	readonly focus: Where | undefined;
	readonly focused: () => void;
}) {
	const { locale } = useMessages(messages);
	const text = useMessageText();
	const at = entryOf(row);
	const state = useRequest(row.request, at && { at });
	const now = useNow(30_000);
	const body = useRef<HTMLDivElement>(null);
	const giveUp = useRef<() => void>(undefined);
	useEffect(() => {
		if (focus === undefined || !unfolded || body.current === null) return;
		focused();
		giveUp.current?.();
		body.current.scrollIntoView({ block: "nearest" });
		// Not on a touch screen, where a field would raise the keyboard.
		if (!matchMedia("(pointer: coarse)").matches) giveUp.current = focusIn(body.current, focus);
	}, [focus, unfolded, focused]);
	useEffect(() => () => giveUp.current?.(), []);
	const { shown = row, title } = state;
	// Pi's other requests (an access, something to make) say more than their words: their whole card then.
	const plain = row.type === Question.name || !row.type.startsWith("pi.");
	const kind =
		title === undefined || row.type === Question.name ? "" : typeof title === "string" ? title : text(title);
	return (
		<li className={styles.row} data-question={row.request} data-unfolded={unfolded ? "" : undefined}>
			<button aria-expanded={unfolded} className={styles.open} onClick={onPress} type="button">
				<span className={styles.title}>{state.renderDescription(shown)}</span>
				<time className={styles.line} dateTime={new Date(row.raisedAt).toISOString()}>
					{agoWords(row.raisedAt, now, locale)}
				</time>
				<ChevronRightIcon />
			</button>
			<div className={styles.line}>
				<From places={places} project={project} row={row} />
				{kind === "" ? null : ` · ${kind}`}
			</div>
			{unfolded ? (
				<div className={styles.body} onKeyDownCapture={sendsWithEnter} onSubmitCapture={onSend} ref={body}>
					{plain || at === undefined ? (
						<>
							{shown.why === "" ? null : <p className={styles.why}>{shown.why}</p>}
							{/* A question's form is the one of a card, close-set: it has nothing more in a sheet. */}
							{row.type === Question.name ? state.renderForm(NO_SHEET) : state.renderForm()}
						</>
					) : (
						<RequestCard at={at} request={row.request} />
					)}
					{state.failed ? <Button onClick={state.retry}>↻</Button> : null}
				</div>
			) : null}
		</li>
	);
}

/** Who asks, as the way to the question in its conversation, with its project where that is another. */
function From({
	row,
	places,
	project,
}: {
	readonly row: RequestView;
	readonly places: Places;
	readonly project?: WorkspaceId;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const linked = useComponent(TranscriptEntryLink) !== undefined;
	const at = entryOf(row);
	const session = row.conversation?.session;
	if (session === undefined) return row.asker;
	const place = places?.get(session);
	const other =
		project === undefined || place?.inside === project ? undefined : places?.get(place?.inside as WorkspaceId);
	const link = (href: string) => (
		<Link className={styles.from} data-question-from="" href={href} variant="inherit">
			{place?.name || t("unnamed")}
		</Link>
	);
	return (
		<>
			{at !== undefined && linked ? (
				<TranscriptEntryLink {...at} entry={Number(at.entry) as never}>
					{link}
				</TranscriptEntryLink>
			) : (
				link(links.href({ kind: "workspace", workspace: session }))
			)}
			{other === undefined ? null : ` · ${other.name}`}
		</>
	);
}

/** What was answered, here or anywhere else, for the moment before the line leaves. */
function Settled({ row, places }: { readonly row: RequestView; readonly places: Places }) {
	const { t } = useMessages(messages);
	const at = entryOf(row);
	const { settled } = useRequest(row.request, at && { at });
	const label = settled?.answer?.kind === "choice" ? settled.answer.label : undefined;
	const words =
		settled === undefined
			? row.description
			: settled.kind === "declined"
				? t("refused")
				: settled.kind !== "resolved"
					? t("gone")
					: settled.answer?.kind === "text"
						? t("answered", settled.answer.text)
						: label === undefined
							? t("allowed")
							: t("answered", typeof label === "string" ? label : t(label ? "yes" : "no"));
	return (
		<li className={styles.settled} data-question-settled={row.request}>
			<CheckIcon />
			<div>
				<div className={styles.title}>{words}</div>
				<div className={styles.line}>{places?.get(row.conversation?.session as WorkspaceId)?.name}</div>
			</div>
		</li>
	);
}
