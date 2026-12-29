// The variables put over a process's own. What was there comes back with the account that leaves, or with the plugin.

import type { Variables } from "./accounts.ts";

export class Environment {
	readonly #env: NodeJS.ProcessEnv;
	readonly #before = new Map<string, string | undefined>();

	constructor(env: NodeJS.ProcessEnv) {
		this.#env = env;
	}

	/** The environment as it was before, for a program that must not get an account's variables. */
	get before(): NodeJS.ProcessEnv {
		return { ...this.#env, ...Object.fromEntries(this.#before) };
	}

	/** Puts `variables` in the place of those put before, in one go: no command sees two accounts. */
	put(variables: Variables): void {
		for (const [name, value] of this.#before) if (!variables.has(name)) this.#set(name, value);
		for (const name of [...this.#before.keys()]) if (!variables.has(name)) this.#before.delete(name);
		for (const [name, value] of variables) {
			if (!this.#before.has(name)) this.#before.set(name, this.#env[name]);
			this.#set(name, value);
		}
	}

	#set(name: string, value: string | undefined): void {
		if (value === undefined) delete this.#env[name];
		else this.#env[name] = value;
	}
}
