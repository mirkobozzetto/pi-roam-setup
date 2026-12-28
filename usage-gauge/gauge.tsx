// The gauge: the five-hour limit of the session's account. The week takes its place once it is the one that will stop
// the work. On hover or press, every Claude account with both its limits and their times: which one to go on with.

import { Meter } from "@earendil-works/elanor-react";
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { ModelProvider, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { Popover, useHeld, useMe, useMessages, useThings } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { messages } from "./messages.ts";
import { AccountUsage, type Limit, type Usage } from "./own.ts";
import styles from "./web.module.css";

const MODEL = ["model"] as const;
const USAGE = ["usage"] as const;
const PROVIDERS = { kind: ModelProvider };
/** As Pi's context meter: a warning from 80%, negative from 95%. */
const NEAR = 80;
const FULL = 95;

export type GaugeProps = { readonly session: SessionId; readonly conversation: ConversationKey };

export function Gauge({ session, conversation }: GaugeProps) {
	const me = useMe();
	const at = useMemo(() => ({ session, conversation }), [session, conversation]);
	const choice = useHeld(ConversationChoice, at, MODEL);
	const provider = choice.kind === "ready" ? choice.held.data.model?.provider : undefined;
	// The server admits owners only: nobody else asks.
	const owner = me?.kind === "person" && me.owner;
	const account = useMemo(() => (owner && provider !== undefined ? { provider } : undefined), [owner, provider]);
	const hold = useHeld(AccountUsage, account, USAGE);
	const usage = hold.kind === "ready" ? hold.held.data.usage : null;
	return usage === null || provider === undefined ? null : <Shown session={session} used={provider} usage={usage} />;
}

function Shown({
	usage: { session: hours, week },
	session,
	used: inUse,
}: {
	readonly usage: Usage;
	readonly session: SessionId;
	readonly used: ProviderId;
}) {
	const { t } = useMessages(messages);
	const weekly = week !== null && week.used >= NEAR && week.used > hours.used;
	const { used } = weekly ? week : hours;
	return (
		<Popover.Root>
			<Popover.Trigger
				aria-label={t("name", t(weekly ? "week" : "session"), used)}
				className={styles.gauge}
				data-usage-gauge={weekly ? "week" : "session"}
				openOnHover
			>
				<Bar className={styles.meter} used={used} />
				<span>
					<span className={styles.which}>{t(weekly ? "weekShort" : "sessionShort")} </span>
					{t("percent", used)}
				</span>
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="end" side="top" sideOffset={4}>
					<Popover.Popup data-usage-gauge-detail="">
						<Popover.Title>{t("title")}</Popover.Title>
						<Accounts inUse={inUse} session={session} />
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** The accounts the session may use, asked for only while this shows. */
function Accounts({ session, inUse }: { readonly session: SessionId; readonly inUse: ProviderId }) {
	const listed = useThings(session as string as WorkspaceId, PROVIDERS);
	const rows = listed.kind === "ready" ? listed.rows : [];
	return (
		<ul className={styles.accounts}>
			{rows.map(({ thing, name }) => (
				<Account
					inUse={(thing as string) === inUse}
					key={thing}
					name={name}
					provider={thing as string as ProviderId}
				/>
			))}
		</ul>
	);
}

/** One account; nothing for one that isn't Claude's, or that couldn't be read. */
function Account({
	provider,
	name,
	inUse,
}: {
	readonly provider: ProviderId;
	readonly name: string;
	readonly inUse: boolean;
}) {
	const { t } = useMessages(messages);
	const account = useMemo(() => ({ provider }), [provider]);
	const hold = useHeld(AccountUsage, account, USAGE);
	const usage = hold.kind === "ready" ? hold.held.data.usage : null;
	if (usage === null) return null;
	return (
		<li data-usage-gauge-account={name}>
			<div className={styles.account}>
				<span className={styles.accountName}>{name}</span>
				{inUse ? <span className={styles.inUse}>{t("inUse")}</span> : null}
			</div>
			<dl className={styles.limits}>
				<Row limit={usage.session} name={t("session")} />
				{usage.week === null ? null : <Row limit={usage.week} name={t("week")} />}
			</dl>
		</li>
	);
}

function Row({ name, limit: { used, resetsAt } }: { readonly name: string; readonly limit: Limit }) {
	const { t } = useMessages(messages);
	const today = resetsAt !== null && new Date(resetsAt).toDateString() === new Date().toDateString();
	return (
		<div>
			<dt>{name}</dt>
			<dd>{t("percent", used)}</dd>
			<dd className={styles.bar}>
				<Bar used={used} />
			</dd>
			<dd className={styles.resets}>
				{resetsAt === null ? t("idle") : t(today ? "resetsToday" : "resetsLater", resetsAt)}
			</dd>
		</div>
	);
}

/** Hidden from assistive technology: the text beside it says the value. */
function Bar({ used, className }: { readonly used: number; readonly className?: string | undefined }) {
	const semantic = used < NEAR ? "neutral" : used < FULL ? "warning" : "negative";
	return (
		<Meter.Root aria-hidden className={className} render={<span />} semantic={semantic} value={used}>
			<Meter.Track className={styles.track} render={<span />}>
				<Meter.Indicator className={semantic === "neutral" ? styles.neutral : undefined} render={<span />} />
			</Meter.Track>
		</Meter.Root>
	);
}
