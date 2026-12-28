// Whose model a local one is, by its identifier alone: apart from the page, so it can be tested alone.

/** The names models go by, each with whose logo it takes: Pi's provider types, and `qwen`, whose mark is ours. */
const FAMILIES = {
	qwen: "qwen",
	qwq: "qwen",
	mistral: "mistral",
	mixtral: "mistral",
	ministral: "mistral",
	magistral: "mistral",
	codestral: "mistral",
	devstral: "mistral",
	pixtral: "mistral",
	gemma: "google",
	codegemma: "google",
	llama: "meta",
	codellama: "meta",
	deepseek: "deepseek",
	"gpt-oss": "openai",
	glm: "zai",
	kimi: "moonshotai",
	minimax: "minimax",
	nemotron: "nvidia",
	mimo: "xiaomi",
} as const;

export type Family = (typeof FAMILIES)[keyof typeof FAMILIES];

/** Not inside another word: a "tinyllama" is not Meta's. */
const NAME = new RegExp(`(?<![a-z])(?:${Object.keys(FAMILIES).join("|")})`, "i");

/**
 * The family `model` names, `undefined` for one it doesn't know. The first name counts, as a "deepseek-r1-distill-qwen"
 * is DeepSeek's; the folders or the repository before the model's own name don't, as in "/opt/llama.cpp/house.gguf".
 */
export function familyOf(model: string): Family | undefined {
	const found = NAME.exec(model.split("/").at(-1) ?? "")?.[0].toLowerCase();
	return found === undefined ? undefined : FAMILIES[found as keyof typeof FAMILIES];
}
