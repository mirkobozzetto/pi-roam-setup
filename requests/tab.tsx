// What the tab shows: its name and how much waits there for the person alone, questions and things to do, no number for none.
// The row and the tab's look are session-tabs', which draws this component wherever a project's tabs show.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Command, plugin, useCommand, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { requestsAt } from "./address.ts";
import { useDesk } from "./desk-hold.ts";
import { ChecklistIcon } from "./icon.tsx";
import { messages } from "./messages.ts";
import { useOpenRequests, usePlaces } from "./open-requests.ts";
import { requestsPlugin } from "./plugin.ts";
import styles from "./web.module.css";

export type TabProps = {
	readonly project: WorkspaceId;
	readonly shown: boolean;
	/** The look of the row's tabs. */
	readonly className: string;
};

/** The place session-tabs keeps before its other tabs, by its name: that plugin may not be installed. */
export const RequestsTab = plugin("mirko.session-tabs").component<TabProps>("requests-tab");

export const OpenRequestsPage: Command = {
	id: requestsPlugin.id("open"),
	title: messages.message("requests"),
	icon: ChecklistIcon,
	keys: ["ctrl+space q"],
};

export function Tab({ project, shown, className }: TabProps) {
	const { t, locale } = useMessages(messages);
	const links = useLinks();
	const places = usePlaces();
	const open = useOpenRequests(project, places);
	const { shown: desk } = useDesk(project, places);
	const questions = open.kind === "ready" ? open.rows.length : 0;
	const count = questions + (desk?.todo.filter(({ done }) => !done).length ?? 0);
	useCommand(OpenRequestsPage, () => links.open(...requestsAt(project)));
	return (
		<a
			aria-current={shown ? "page" : undefined}
			aria-label={count > 0 ? t("waitingForYou", count) : undefined}
			className={count > 0 ? `${className} ${styles.waiting}` : className}
			data-requests-tab={count}
			href={links.href(...requestsAt(project))}
		>
			<span className={styles.icon}>
				<ChecklistIcon />
			</span>
			{t("requests")}
			{count > 0 ? <span className={styles.tabCount}>{count.toLocaleString(locale)}</span> : null}
		</a>
	);
}
