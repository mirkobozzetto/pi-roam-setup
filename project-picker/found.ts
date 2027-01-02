// The folders found for the text in the field, the newest text's only, asked again while the disk is being read.

import { withAbortSignal } from "@earendil-works/pi-roam/v1";
import { type PlainAccess, useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import type { Folders, Found } from "./own.ts";

const AGAIN_MS = 300;

export type FoundNow = {
	/** The last answer, which may be an older text's: `fresh` says whether it is this one's. */
	readonly found: Found;
	readonly fresh: boolean;
	readonly error: string | undefined;
};

/** `still`: the list is being walked through, so it may not change under the person. */
export function useFound(
	folders: PlainAccess<typeof Folders>,
	text: string,
	also: readonly string[],
	still: boolean,
): FoundNow {
	const { overlap } = useAction();
	const [last, setLast] = useState<Answer>();
	const [turn, setTurn] = useState(0);
	const beside = JSON.stringify(also);
	// biome-ignore lint/correctness/useExhaustiveDependencies: another turn asks the same again.
	useEffect(() => {
		const ended = new AbortController();
		void overlap((context) =>
			folders.find({ text, also: JSON.parse(beside) }, withAbortSignal(ended.signal, context)),
		).then((answer) => {
			if (ended.signal.aborted) return;
			setLast(
				answer.kind === "done"
					? { text, found: answer.value, error: undefined }
					: { text, found: NOTHING, error: answer.error },
			);
		});
		return () => ended.abort();
	}, [overlap, folders, text, beside, turn]);
	const fresh = last?.text === text;
	const again = fresh && last.found.looking && !still;
	// biome-ignore lint/correctness/useExhaustiveDependencies: each answer waits anew.
	useEffect(() => {
		if (!again) return;
		const timer = setTimeout(() => setTurn((now) => now + 1), AGAIN_MS);
		return () => clearTimeout(timer);
	}, [again, last]);
	return { found: last?.found ?? NOTHING, fresh, error: fresh ? last.error : undefined };
}

/** The action's own error would also tell of the questions given up for a newer one. */
type Answer = { readonly text: string; readonly found: Found; readonly error: string | undefined };

const NOTHING: Found = { folders: [], looking: false, problem: null };
