// One tab: its model provider's logo, its session's name, whether it is private where its model is local, what the session
// is doing, and on hover the model and account.
// The models' names are read only while the tooltip is open.

import { Tooltip } from "@earendil-works/elanor-react";
import type { ThingListRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { messages as sessionsMessages } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorIcon, LockIcon, PublicIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { shownChoice, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import {
	markOf,
	type RowStatus,
	reasonOf,
	SessionMark,
	useFailureWords,
} from "@earendil-works/pi-roam/v1/web/sessions";
import { memo } from "react";
import { AccountLogo, type Privacy, useAccount, usePrivacy } from "./account.tsx";
import { messages } from "./messages.ts";
import styles from "./web.module.css";

const HINT_DELAY_MS = 300;

type TabProps = {
	readonly session: WorkspaceId;
	readonly name: string;
	readonly shown: boolean;
	/** Whether a drag may move it: every tab but the main one. */
	readonly movable: boolean;
	/** The session's row facts; `undefined` while they load. */
	readonly status: RowStatus | undefined;
	/** Whether its agent asked the person something still open. */
	readonly asks: boolean;
	/** The model providers' things the project's sessions may use; `undefined` while they load. */
	readonly providers: readonly ThingListRow[] | undefined;
};

export const SessionTab = memo(function SessionTab({
	session,
	name,
	shown,
	movable,
	status,
	asks,
	providers,
}: TabProps) {
	const { t } = useMessages(messages);
	const { t: say } = useMessages(sessionsMessages);
	const links = useLinks();
	const { choice, account } = useAccount(session, providers);
	const privacy = usePrivacy(session, account);
	const state = status === undefined ? "idle" : markOf(status);
	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				delay={HINT_DELAY_MS}
				render={
					<a
						aria-current={shown ? "page" : undefined}
						className={styles.tab}
						data-privacy={privacy}
						data-session-tab={session}
						draggable={movable}
						href={links.href({ kind: "workspace", workspace: session })}
					>
						{state === "working" ? (
							<span
								aria-label={say("markWorking")}
								className={`${styles.marked} ${styles.busy}`}
								data-session-working=""
								role="img"
							>
								<AccountLogo account={account} />
							</span>
						) : (
							<AccountLogo account={account} />
						)}
						<span className={styles.name}>{name || t("unnamed")}</span>
						{privacy === undefined ? null : (
							<span
								aria-label={t(privacy)}
								className={`${styles.mark} ${styles.privacy}`}
								data-session-mark={privacy}
								role="img"
							>
								{privacy === "private" ? <LockIcon /> : <PublicIcon />}
							</span>
						)}
						<Marks asks={asks} status={status} />
					</a>
				}
			/>
			<Tooltip.Portal>
				<Tooltip.Positioner side="bottom">
					<Tooltip.Popup data-session-tab-hint="">
						<Hint
							account={account?.name}
							asks={asks}
							choice={choice}
							name={name}
							privacy={privacy}
							session={session}
							status={status}
						/>
					</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
});

/**
 * What the session is doing beside its logo's ring, each state a shape of its own: a question open for the person,
 * an answer not read yet, or failed. At work the ring on the logo says it, and nothing is added; while there is nothing
 * to say, nothing. A failed one takes an icon, as Pi's mark for it is the unread dot in another colour.
 */
function Marks({ status, asks }: Pick<TabProps, "status" | "asks">) {
	const { t } = useMessages(messages);
	const { t: say } = useMessages(sessionsMessages);
	const state = status === undefined ? "idle" : markOf(status);
	return (
		<>
			{state === "failed" ? (
				<span
					aria-label={say("markFailed")}
					className={`${styles.mark} ${styles.failed}`}
					data-session-mark="failed"
					role="img"
				>
					<ErrorIcon />
				</span>
			) : null}
			{asks ? (
				<span
					aria-label={t("asks")}
					className={`${styles.mark} ${styles.asks}`}
					data-session-mark="asks"
					role="img"
				>
					?
				</span>
			) : null}
			{state === "unread" && !asks ? <SessionMark status="unread" /> : null}
		</>
	);
}

/** The tooltip's lines: the name whole, the model and its account, private or public if local, what the session is doing. */
function Hint({
	session,
	name,
	choice,
	account,
	status,
	asks,
	privacy,
}: Pick<TabProps, "session" | "name" | "status" | "asks"> & {
	readonly privacy: Privacy | undefined;
	readonly choice: ModelChoice | undefined;
	readonly account: string | undefined;
}) {
	const { t } = useMessages(messages);
	const { t: say } = useMessages(sessionsMessages);
	const models = useSessionModels(session, "own");
	const state = status === undefined ? "idle" : markOf(status);
	const reason = state === "failed" && status !== undefined ? reasonOf(status) : undefined;
	const why = useFailureWords(reason === undefined ? undefined : { reason }) ?? reason;
	const lines = [name || t("unnamed")];
	if (choice !== undefined) {
		const model = shownChoice(models.kind === "ready" ? models.rows : undefined, choice).name;
		lines.push(account === undefined ? model : `${model} · ${account}`);
	}
	if (privacy !== undefined) lines.push(t(privacy));
	if (state === "working") lines.push(say("markWorking"));
	if (state === "failed") lines.push(why === undefined ? say("markFailed") : say("markFailedWhy", why));
	if (asks) lines.push(t("asks"));
	else if (state === "unread") lines.push(say("markUnread"));
	return lines.map((line) => <div key={line}>{line}</div>);
}
