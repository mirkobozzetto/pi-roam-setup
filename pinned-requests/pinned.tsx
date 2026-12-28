// The requests above the message box, as an accordion: a head that hides them all or brings them back, then one at a time
// as Pi's own card, under its words where there are several. The card shown last stays mounted while its request is open,
// out of sight when hidden or when the conversation shows its own: a sheet opened from it stays open.

import { Link } from "@earendil-works/elanor-react";
import type { RequestId } from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	ExpandMoreIcon,
	plugin,
	RequestCard,
	useComponent,
	useMessages,
	usePageSlot,
	useRequest,
} from "@earendil-works/pi-roam/v1/web";
import { type SessionComposerProps, TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { messages } from "./messages.ts";
import { focusIn, sendsWithEnter, useOnward, type Where } from "./onward.ts";
import { type OpenRequest, useOpenRequests } from "./open-requests.ts";
import type { Shared } from "./shared.ts";
import { SideContext } from "./sides.tsx";
import styles from "./web.module.css";

/** How long a card is out of sight before it is pinned: a scroll past it, or a page still loading, pins nothing. */
const AWAY = 250;

/** Pi's own width for its phone form. */
const PHONE = "(max-width: 48rem)";

/** Whether the person hid a conversation's requests, kept from one session to the next; `undefined`: they didn't say. */
const Hidden = plugin("mirko.pinned-requests").pageSlot<boolean | undefined>("hidden", { initial: undefined });

const NOTHING: readonly OpenRequest[] = [];

export function Pinned({ session, conversation, shared }: SessionComposerProps & { readonly shared: Shared }) {
	const { t, locale } = useMessages(messages);
	const listed = useOpenRequests(session, conversation);
	const open = listed ?? NOTHING;
	useSyncExternalStore(shared.subscribe, shared.version);
	const away = open.filter(({ request }) => !shared.seen(request));
	const awayIds = away.map(({ request }) => request).join(" ");
	const [settled, setSettled] = useState("");
	useEffect(() => {
		const timer = setTimeout(() => setSettled(awayIds), AWAY);
		return () => clearTimeout(timer);
	}, [awayIds]);
	const pinned = away.filter(({ request }) => settled.split(" ").includes(request));

	const [said, setSaid] = usePageSlot(Hidden, session);
	// On a phone a card would hide the conversation.
	const hidden = said ?? matchMedia(PHONE).matches;
	const none = listed?.length === 0;
	useEffect(() => {
		// All answered: the next one shows again.
		if (none) setSaid(undefined);
	}, [none, setSaid]);

	/** The one unfolded by hand; `null`: none, folded by hand. */
	const [chosen, setChosen] = useState<RequestId | null>();
	const [focus, setFocus] = useState<Where>();
	const { sending } = useOnward(
		pinned.map(({ request }) => request),
		(request, where, free) => {
			setChosen(request);
			if (free) setFocus(where);
		},
		// The last one answered: back to the message.
		(free) => {
			if (free) document.querySelector<HTMLElement>(`[data-composer] [role="textbox"]`)?.focus();
		},
	);
	const unfolded = chosen === null ? undefined : (pinned.find(({ request }) => request === chosen) ?? pinned[0]);
	const last = useRef<RequestId>(undefined);
	const mounted = unfolded ?? open.find(({ request }) => request === last.current) ?? away[0];
	useEffect(() => {
		last.current = mounted?.request;
	});
	if (mounted === undefined) return null;
	const [first] = pinned;
	const several = pinned.length > 1;
	return (
		<section
			aria-label={t("region")}
			className={styles.pinned}
			data-pinned-request={first?.request}
			data-unfolded={first === undefined || hidden ? undefined : ""}
			ref={first === undefined ? undefined : shared.place}
		>
			{first === undefined ? null : (
				<div className={styles.line}>
					<Fold
						mark="data-pinned-fold"
						onPress={() => {
							setSaid(!hidden);
							setFocus(hidden ? "first" : undefined);
						}}
						open={!hidden}
					>
						{hidden && !several ? <Title {...first} /> : t("waiting", pinned.length)}
					</Fold>
					{hidden ? (
						<span className={styles.count} data-pinned-count="">
							{pinned.length.toLocaleString(locale)}
						</span>
					) : several ? null : (
						<ToCard at={first.at} />
					)}
				</div>
			)}
			<ul className={styles.list}>
				{open.map((each) => (
					<Item
						focus={focus}
						focused={() => setFocus(undefined)}
						key={each.request}
						mounted={each === mounted}
						onPress={() => {
							setChosen(each === unfolded ? null : each.request);
							setFocus(each === unfolded ? undefined : "first");
						}}
						onSend={() => sending(each.request)}
						open={each}
						several={several}
						shared={shared}
						shown={!hidden && pinned.includes(each)}
						unfolded={each === unfolded}
					/>
				))}
			</ul>
		</section>
	);
}

/** A request: its words where there are several, and its card while it is the one unfolded. */
function Item({
	open: { request, at },
	several,
	shown,
	unfolded,
	mounted,
	onPress,
	onSend,
	focus,
	focused,
	shared,
}: {
	readonly open: OpenRequest;
	readonly several: boolean;
	readonly shown: boolean;
	readonly unfolded: boolean;
	readonly mounted: boolean;
	readonly onPress: () => void;
	readonly onSend: () => void;
	/** Unfolded by a press, or as the one before was answered: where in it the focus goes, once. */
	readonly focus: Where | undefined;
	readonly focused: () => void;
	readonly shared: Shared;
}) {
	const card = useRef<HTMLDivElement>(null);
	const whole = shown && unfolded;
	useLayoutEffect(() => {
		if (whole) shared.shows(request, "pinned");
	}, [whole, request, shared]);
	const giveUp = useRef<() => void>(undefined);
	useEffect(() => {
		if (focus === undefined || !whole || card.current === null) return;
		focused();
		giveUp.current?.();
		// Not on a touch screen, where a field would raise the keyboard.
		if (!matchMedia("(pointer: coarse)").matches) giveUp.current = focusIn(card.current, focus);
	}, [focus, whole, focused]);
	useEffect(() => () => giveUp.current?.(), []);
	return (
		<li className={shown ? styles.item : styles.gone} data-pinned-item={shown ? request : undefined}>
			{shown && several ? (
				<div className={styles.line}>
					<Fold mark="data-pinned-row" onPress={onPress} open={unfolded}>
						<Title at={at} request={request} />
					</Fold>
					{unfolded ? <ToCard at={at} /> : null}
				</div>
			) : null}
			{mounted ? (
				<div
					className={whole ? styles.card : styles.away}
					inert={!whole}
					onKeyDownCapture={sendsWithEnter}
					onSubmitCapture={onSend}
					ref={card}
				>
					<SideContext value="pinned">
						<RequestCard at={at} request={request} />
					</SideContext>
				</div>
			) : null}
		</li>
	);
}

/** A line that folds and unfolds what is under it, all along its width. */
function Fold({
	open,
	onPress,
	mark,
	children,
}: {
	readonly open: boolean;
	readonly onPress: () => void;
	readonly mark: `data-${string}`;
	readonly children: ReactNode;
}) {
	return (
		<button aria-expanded={open} className={styles.fold} onClick={onPress} type="button" {...{ [mark]: "" }}>
			{open ? <ExpandMoreIcon /> : <ChevronRightIcon />}
			<span className={styles.title}>{children}</span>
		</button>
	);
}

/** The request's words, as Pi's card heads them. */
function Title({ request, at }: Pick<OpenRequest, "request" | "at">) {
	const { shown, renderDescription } = useRequest(request, { at });
	return shown === undefined ? null : renderDescription(shown);
}

/** The way to the card in the conversation. */
function ToCard({ at }: Pick<OpenRequest, "at">) {
	const { t } = useMessages(messages);
	const linked = useComponent(TranscriptEntryLink) !== undefined;
	const entry = Number(at.entry);
	if (!linked || !Number.isSafeInteger(entry)) return null;
	return (
		<TranscriptEntryLink conversation={at.conversation} entry={entry as never} session={at.session}>
			{(href) => (
				<Link
					className={styles.toCard}
					// Leads there again from the same address.
					data-pi-roam-reactivate=""
					data-pinned-title=""
					href={href}
					variant="inherit"
				>
					{t("toCard")}
				</Link>
			)}
		</TranscriptEntryLink>
	);
}
