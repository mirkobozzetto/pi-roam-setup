// A project's questions: a view of the project (`page.tsx`), shown in the coding app's main area, and the tab leading
// there (`tab.tsx`), which session-tabs draws.
//
// The coding app shows a project's own view and gives it the piece of the address. Pi has no way to show another view
// there, so the part that hosts a view is wrapped in place (`wrap.ts`): at the questions' piece it is asked for theirs.
// The tab is offered only while the wrap holds: on a Pi of another shape there is no tab, and nothing else changes.

import { contribute, defineFacet, Translations, type Writable } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import {
	Components,
	command,
	componentOf,
	HostedView,
	pageHold,
	useRegistry,
	workspaceView,
} from "@earendil-works/pi-roam/v1/web";
import { type ComponentProps, type ComponentType, useLayoutEffect } from "react";
import { areQuestions, QuestionsView } from "./address.ts";
import { messages } from "./messages.ts";
import { QUESTIONS_READ, Questions } from "./page.tsx";
import { projectQuestionsPlugin } from "./plugin.ts";
import { OpenQuestionsPage, QuestionsTab, Tab } from "./tab.tsx";
import { wrapIn } from "./wrap.ts";

type HostedProps = ComponentProps<typeof HostedView>;
type Offered = readonly ReturnType<typeof componentOf>[];

const TAB: Offered = [componentOf(QuestionsTab, Tab)];
const START: readonly string[] = [];

export default defineFacet((host, self) => {
	self.contribute(Translations, messages.translations);
	command(self, OpenQuestionsPage);
	workspaceView(self, {
		id: QuestionsView,
		title: messages.message("questions"),
		component: Questions,
		read: QUESTIONS_READ,
		kinds: [Project],
	});
	let offered: Writable<Offered> | undefined;
	contribute(host, projectQuestionsPlugin.id("tab"), (object) => {
		offered = object.writable<Offered>([]);
		object.contribute(Components, offered);
	});
	/** A new list makes the registry's value anew too, so what was drawn before the wrap draws again. */
	const offer = (tabs: Offered) => {
		try {
			offered?.set(tabs);
		} catch {
			// Its object ended: its entries left the registry, whose readers drew again for that.
		}
	};
	pageHold(self, function ProjectQuestions() {
		const entry = useRegistry(Components)?.get(HostedView.name)?.value;
		useLayoutEffect(() => {
			const undo = wrapIn<(props: HostedProps) => unknown>(entry, "component", (builtIn, holds) => {
				const BuiltIn = builtIn as ComponentType<HostedProps>;
				return (props) =>
					holds() && areQuestions(props.target, props.piece) ? (
						<BuiltIn {...props} piece={START} view={QuestionsView} />
					) : (
						<BuiltIn {...props} />
					);
			});
			if (undo === undefined) return;
			offer([...TAB]);
			return () => {
				undo();
				offer([]);
			};
		}, [entry]);
		return null;
	});
});
