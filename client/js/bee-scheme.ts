// BeeRoom: light/dark picked by the page that frames us (e.g. bajubesi.com.my).
// ?scheme=light|dark sets it for the first paint (the server also writes it into
// <html data-scheme>, this covers pages served from the service worker cache);
// postMessage {type: "bb-scheme", scheme} from an allowed parent switches it live.
// Allowed parents = config frameAncestors, which the server puts in data-bee-parents.
// Only themes that read data-scheme (bajubesi) change; the others ignore it.
// postMessage {type: "bb-compose", text} from an allowed parent puts text (a story link)
// into the message box without sending it; the reply {type: "bb-compose-done", ok} says
// whether there was a box (false = not joined yet).

const root = document.documentElement;

export function setScheme(scheme: unknown) {
	if (scheme === "light" || scheme === "dark") {
		root.dataset.scheme = scheme;
	}
}

// Add text to the end of the message box (only while joined), and focus it.
export function composeInto(text: unknown): boolean {
	const input = document.getElementById("input") as HTMLTextAreaElement | null;

	if (!input || typeof text !== "string" || !text.trim()) {
		return false;
	}

	const clean = text
		.replace(/[\r\n]+/g, " ")
		.trim()
		.slice(0, 400);
	input.value = input.value.trim() ? input.value.trimEnd() + " " + clean : clean;
	input.dispatchEvent(new Event("input", {bubbles: true}));
	input.focus();
	return true;
}

export function isAllowedParent(origin: string, parents = root.dataset.beeParents || "") {
	return parents.split(" ").filter(Boolean).includes(origin);
}

setScheme(new URLSearchParams(window.location.search).get("scheme"));

if (window.parent !== window) {
	window.addEventListener("message", (e: MessageEvent) => {
		if (e.source !== window.parent || !isAllowedParent(e.origin)) {
			return;
		}

		const data = e.data as {type?: unknown; scheme?: unknown; text?: unknown} | null;

		if (data && typeof data === "object" && data.type === "bb-scheme") {
			setScheme(data.scheme);
		}

		if (data && typeof data === "object" && data.type === "bb-compose") {
			const ok = composeInto(data.text);
			(e.source as Window).postMessage({type: "bb-compose-done", ok}, e.origin);
		}
	});
}
