// BeeRoom: light/dark picked by the page that frames us (e.g. bajubesi.com.my).
// ?scheme=light|dark sets it for the first paint (the server also writes it into
// <html data-scheme>, this covers pages served from the service worker cache);
// postMessage {type: "bb-scheme", scheme} from an allowed parent switches it live.
// Allowed parents = config frameAncestors, which the server puts in data-bee-parents.
// Only themes that read data-scheme (bajubesi) change; the others ignore it.

const root = document.documentElement;

export function setScheme(scheme: unknown) {
	if (scheme === "light" || scheme === "dark") {
		root.dataset.scheme = scheme;
	}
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

		const data = e.data as {type?: unknown; scheme?: unknown} | null;

		if (data && typeof data === "object" && data.type === "bb-scheme") {
			setScheme(data.scheme);
		}
	});
}
