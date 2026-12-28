// Whose model an identifier names, on the identifiers local servers really give.
import assert from "node:assert/strict";
import { it } from "node:test";
import { familyOf } from "../families.ts";

const NAMED = {
	qwen: ["qwen3:8b", "Qwen/Qwen3-32B-GGUF", "hf.co/unsloth/Qwen2.5-Coder-7B-Instruct-GGUF:Q4_K_M", "qwq:32b"],
	mistral: ["mistral-small3.2", "mistralai/Devstral-Small-2507", "mixtral:8x7b", "magistral:24b", "codestral"],
	google: ["gemma3:27b", "mlx-community/gemma-3n-E4B-it-4bit", "codegemma:7b"],
	meta: ["llama3.3:70b", "meta-llama/Llama-4-Scout-17B", "codellama:13b", "NousResearch/Hermes-3-Llama-3.1-8B"],
	deepseek: ["deepseek-r1:14b", "deepseek-ai/DeepSeek-R1-Distill-Qwen-32B"],
	openai: ["gpt-oss:20b", "openai/gpt-oss-120b"],
	zai: ["glm-4.6"],
	moonshotai: ["moonshotai/Kimi-K2-Instruct"],
	nvidia: ["nemotron-3-nano:30b"],
	minimax: ["MiniMax-M2"],
};

it("names the maker of a model by its identifier, the first name in it", () => {
	for (const [family, ids] of Object.entries(NAMED)) for (const id of ids) assert.equal(familyOf(id), family, id);
});

it("names nobody for a model it doesn't know, whatever folder or server it is in", () => {
	for (const id of ["house-writer:7b", "ollama/house-writer", "/opt/llama.cpp/house.gguf", "tinyllama", "phi4", ""])
		assert.equal(familyOf(id), undefined, id);
});
