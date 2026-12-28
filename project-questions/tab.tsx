// What the tab shows: its name and how many requests are open, no number for none. The row and the tab's look are
// session-tabs', which draws this component wherever a project's tabs show.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	type Command,
	ForumIcon,
	plugin,
	useCommand,
	useLinks,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { questionsAt } from "./address.ts";
import { messages } from "./messages.ts";
import { useOpenQuestions } from "./open-questions.ts";
import { projectQuestionsPlugin } from "./plugin.ts";
import styles from "./web.module.css";

export type TabProps = {
	readonly project: WorkspaceId;
	readonly shown: boolean;
	/** The look of the row's tabs. */
	readonly className: string;
};

/** The place session-tabs keeps before its other tabs, by its name: that plugin may not be installed. */
export const QuestionsTab = plugin("mirko.session-tabs").component<TabProps>("questions-tab");

export const OpenQuestionsPage: Command = {
	id: projectQuestionsPlugin.id("open"),
	title: messages.message("questions"),
	icon: ForumIcon,
	keys: ["ctrl+space q"],
};

const CHILDREN = ["children"] as const;

export function Tab({ project, shown, className }: TabProps) {
	const { t, locale } = useMessages(messages);
	const links = useLinks();
	const hold = useWorkspace(project, CHILDREN);
	const open = useOpenQuestions(project, hold.kind === "ready" ? hold.held.data.children.rows : NOBODY);
	const count = open.kind === "ready" ? open.rows.length : 0;
	useCommand(OpenQuestionsPage, () => links.open(...questionsAt(project)));
	return (
		<a
			aria-current={shown ? "page" : undefined}
			aria-label={count > 0 ? t("waiting", count) : undefined}
			className={count > 0 ? `${className} ${styles.waiting}` : className}
			data-questions-tab={count}
			href={links.href(...questionsAt(project))}
		>
			<span className={styles.icon}>
				<ForumIcon />
			</span>
			{t("questions")}
			{count > 0 ? <span className={styles.count}>{count.toLocaleString(locale)}</span> : null}
		</a>
	);
}

const NOBODY = [] as const;
