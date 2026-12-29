// Renaming an account from the list: a right click turns its row into a field. It renames Pi's own thing, so the name
// changes wherever Pi shows it.

import { Input } from "@earendil-works/elanor-react";
import {
	type Context,
	type KindName,
	NAME_MAX,
	PI_WORKSPACE,
	type ThingId,
	ThingsList,
} from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useHeld, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type KeyboardEvent, type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { messages } from "./messages.ts";
import styles from "./web.module.css";

export type Rename = (name: string, ctx: Context) => Promise<unknown>;

/** `ThingsList`'s word for no filter. */
const EVERY_KIND = "" as KindName;
const LIST = ["list"] as const;
const NO_READ = [] as const;

/** Renames `account` where it lives, for who may there: here or in a place above. */
export function useRename(account: string): Rename | undefined {
	const route = useRoute();
	const at = route.kind === "target" || route.kind === "at" ? route.target.workspace : PI_WORKSPACE;
	const params = useMemo(() => ({ workspace: at, kind: EVERY_KIND, from: "" }) as const, [at]);
	const things = useHeld(ThingsList, params, LIST);
	const row = things.kind === "ready" ? things.held.data.list.rows.find(({ thing }) => thing === account) : undefined;
	const home = useWorkspace(row === undefined ? undefined : (row.from ?? at), NO_READ);
	const rename = home.kind === "ready" ? home.held.can.rename : undefined;
	if (row === undefined || rename === undefined) return undefined;
	return (name, ctx) => rename.renameThing({ thing: account as ThingId, name }, ctx);
}

/** The field in the row's place: Enter and leaving it save, Escape and an empty name change nothing. */
export function RenameField({
	account,
	name,
	onEnd,
	leave,
}: {
	readonly account: string;
	readonly name: string;
	readonly onEnd: () => void;
	/** Holds what saves, for the list that closes under the field: it goes before the field can tell it was left. */
	readonly leave: RefObject<(() => void) | undefined>;
}) {
	const { t } = useMessages(messages);
	const rename = useRename(account);
	const { run, error } = useAction();
	const [draft, setDraft] = useState(name);
	const field = useRef<HTMLInputElement>(null);
	/** Enter, then the blur of the field that leaves: one save. */
	const ending = useRef(false);
	useLayoutEffect(() => {
		field.current?.focus();
		field.current?.select();
	}, []);
	const save = async () => {
		if (ending.current) return;
		const next = draft.trim();
		if (next !== "" && next !== name) {
			if (rename === undefined) return;
			ending.current = true;
			const result = await run((ctx) => rename(next, ctx));
			ending.current = false;
			if (result.kind === "failed") return;
		}
		ending.current = true;
		onEnd();
	};
	useEffect(() => {
		leave.current = () => void save();
		return () => {
			leave.current = undefined;
		};
	});
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		// The keys are the field's: the list would look for an account by its first letters.
		event.stopPropagation();
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Enter") {
			event.preventDefault();
			void save();
		} else if (event.key === "Escape") {
			event.preventDefault();
			ending.current = true;
			onEnd();
		}
	};
	return (
		<div className={styles.rename}>
			<Input
				aria-label={t("rename", name)}
				autoComplete="off"
				data-account-switch-rename=""
				maxLength={NAME_MAX}
				onBlur={() => void save()}
				onKeyDown={onKeyDown}
				onValueChange={setDraft}
				ref={field}
				value={draft}
			/>
			<ErrorLine text={error} />
		</div>
	);
}
