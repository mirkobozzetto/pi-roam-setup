// The GitHub account of a session: its name, and the list of this machine's. Orange while it is not its folder's.

import { Dropdown } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useHeld, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { GithubMark } from "./icon.tsx";
import { messages } from "./messages.ts";
import { SessionGithub, type Shown } from "./own.ts";
import styles from "./web.module.css";

const SHOWN = ["shown"] as const;

export type AccountButtonProps = { readonly session: SessionId };

export function AccountButton({ session }: AccountButtonProps) {
	const at = useMemo(() => ({ session }), [session]);
	const hold = useHeld(SessionGithub, at, SHOWN);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { error, run } = useAction(held?.can.configure);
	const may = held?.can.configure;
	const shown = held?.data.shown ?? null;
	if (may === undefined || shown === null) return null;
	return (
		<>
			<Accounts pick={(account) => void run((ctx) => may.pick({ account }, ctx))} shown={shown} />
			<ErrorLine text={error} />
		</>
	);
}

function Accounts({
	shown: { accounts, used, folders },
	pick,
}: {
	readonly shown: Shown;
	readonly pick: (account: string) => void;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const loginOf = (account: string | null) => accounts.find(({ name }) => name === account)?.login;
	const login = loginOf(used);
	const own = loginOf(folders);
	const other = login !== undefined && own !== undefined && used !== folders;
	const label = login === undefined ? t("choose") : other ? t("other", login, own) : t("account", login);
	return (
		<Dropdown.Root
			onOpenChange={popup.onOpenChange}
			onValueChange={(account: string | null) => {
				if (account !== null && account !== used) pick(account);
			}}
			open={popup.open}
			value={used}
		>
			<Dropdown.Trigger
				aria-label={label}
				className={styles.account}
				data-github-account={other ? "other" : "own"}
				density="compact"
				title={label}
				variant="ghost"
			>
				<span className={styles.parts}>
					<GithubMark />
					<span className={styles.login} data-github-account-login="">
						{login ?? t("choose")}
					</span>
				</span>
			</Dropdown.Trigger>
			<Dropdown.Portal>
				<Dropdown.Positioner>
					<Dropdown.Popup data-github-accounts="">
						<Dropdown.List>
							{accounts.map(({ name, login }) => (
								<Dropdown.Item data-github-accounts-item={login} key={name} value={name}>
									<Dropdown.ItemText>
										{login}
										{other && name === folders ? (
											<span className={styles.folders}>{t("folders")}</span>
										) : null}
									</Dropdown.ItemText>
									<Dropdown.ItemIndicator />
								</Dropdown.Item>
							))}
						</Dropdown.List>
					</Dropdown.Popup>
				</Dropdown.Positioner>
			</Dropdown.Portal>
		</Dropdown.Root>
	);
}
