// A project's questions, each as Pi's own request card under the name of the session that asks it: its rights, its
// buttons and its sheets are Pi's, and the answer goes to the session as from the conversation.

import { Card, Link } from "@earendil-works/elanor-react";
import type { RequestView } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	ErrorLine,
	ForumIcon,
	RequestCard,
	RequestSheet,
	useComponent,
	useLinks,
	useMessages,
	useRequest,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { TitledPage } from "@earendil-works/pi-roam/v1/web/things";
import { TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import { useRef } from "react";
import { messages } from "./messages.ts";
import { focusIn, sendsWithEnter, useOnward } from "./onward.ts";
import { type OpenQuestions, useOpenQuestions } from "./open-questions.ts";
import styles from "./web.module.css";

export const QUESTIONS_READ = ["children"] as const;

export function Questions({ workspace, held }: WorkspaceViewProps<typeof QUESTIONS_READ>) {
	const { t } = useMessages(messages);
	const { rows } = held.data.children;
	const open = useOpenQuestions(workspace, rows);
	return (
		<div className={styles.page} data-project-questions={workspace}>
			<TitledPage Icon={ForumIcon} subtitle={t("subtitle")} title={t("questions")}>
				<List nameOf={(session) => rows.find((row) => row.workspace === session)?.name} open={open} />
			</TitledPage>
		</div>
	);
}

type NameOf = (session: string) => string | undefined;

function List({ open, nameOf }: { readonly open: OpenQuestions; readonly nameOf: NameOf }) {
	const { t } = useMessages(messages);
	switch (open.kind) {
		case "loading":
			return null;
		case "failed":
			return <ErrorLine text={open.error} />;
		case "ready":
			if (open.rows.length === 0)
				return (
					<p className={styles.none} data-no-questions="">
						{t("none")}
					</p>
				);
			return <Rows nameOf={nameOf} rows={open.rows} />;
	}
}

/** Answered, a question leaves and the next one takes the focus, in sight. */
function Rows({ rows, nameOf }: { readonly rows: readonly RequestView[]; readonly nameOf: NameOf }) {
	const list = useRef<HTMLOListElement>(null);
	const { sending } = useOnward(
		rows.map(({ request }) => request),
		(request, where, free) => {
			const item = [...(list.current?.children ?? [])].find(
				(each) => each instanceof HTMLElement && each.dataset.question === request,
			);
			if (!free || item === undefined || matchMedia("(pointer: coarse)").matches) return;
			item.scrollIntoView({ block: "nearest" });
			focusIn(item.lastElementChild ?? item, where);
		},
		() => {},
	);
	return (
		<ol className={styles.list} ref={list}>
			{rows.map((row) => (
				<li
					className={styles.item}
					data-question={row.request}
					key={row.request}
					onKeyDownCapture={sendsWithEnter}
					onSubmitCapture={() => sending(row.request)}
				>
					<From name={nameOf(row.conversation?.session ?? "")} row={row} />
					<Body row={row} />
				</li>
			))}
		</ol>
	);
}

/** The request's entry in its conversation, once it is written there. */
function entryOf({ conversation }: RequestView) {
	if (conversation?.entry === undefined) return undefined;
	const { session, key, entry } = conversation;
	return { session, conversation: key as ConversationKey, entry };
}

/** Who asks, as the way to the question in its conversation, and since when. */
function From({ row, name }: { readonly row: RequestView; readonly name: string | undefined }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const linked = useComponent(TranscriptEntryLink) !== undefined;
	const at = entryOf(row);
	const session = row.conversation?.session;
	const words = session === undefined ? row.asker : name || t("unnamed");
	const link = (href: string) => (
		<Link className={styles.name} data-question-from="" href={href} variant="inherit">
			{words}
		</Link>
	);
	return (
		<div className={styles.from}>
			{at !== undefined && linked ? (
				<TranscriptEntryLink {...at} entry={Number(at.entry) as never}>
					{link}
				</TranscriptEntryLink>
			) : session === undefined ? (
				<span className={styles.name}>{words}</span>
			) : (
				link(links.href({ kind: "workspace", workspace: session }))
			)}
			<time dateTime={new Date(row.raisedAt).toISOString()}>
				<TimeAgo at={row.raisedAt} />
			</time>
		</div>
	);
}

function Body({ row }: { readonly row: RequestView }) {
	const at = entryOf(row);
	return at === undefined ? <Whole row={row} /> : <RequestCard at={at} request={row.request} />;
}

/** Pi's card is one of a conversation's entry: a request with none shows as its sheet does. */
function Whole({ row }: { readonly row: RequestView }) {
	const state = useRequest(row.request);
	return (
		<Card className={styles.whole}>
			{/* The line above already says who asks. */}
			<RequestSheet requester="" state={state} />
		</Card>
	);
}
