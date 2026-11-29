import Config from "../config";
import packages from "./packages/index";

function escapeAttr(str: string): string {
	return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

// The pages allowed to frame BeeRoom (config frameAncestors): plain
// http(s)://host[:port] origins only, anything else is dropped.
export function allowedFrameAncestors(): string[] {
	return (Config.values.frameAncestors || [])
		.map(String)
		.filter((o) => /^https?:\/\/[a-z0-9.\-[\]:]+$/i.test(o));
}

// scheme is "light", "dark" or "" (from ?scheme= on the page URL): a framing page
// picks light/dark for the first paint; themes that support it read data-scheme.
export function injectServerConfig(html: string, scheme = ""): string {
	const theme = escapeAttr(Config.values.theme);
	const themeColor = escapeAttr(Config.values.themeColor);
	const stylesheets = packages.getStylesheets();

	const themeLink = `<link id="theme" rel="stylesheet" href="themes/${theme}.css" data-server-theme="${theme}">`;
	const packageLinks = stylesheets
		.map((css) => `\t<link rel="stylesheet" href="packages/${escapeAttr(css)}">`)
		.join("\n");

	// Inject theme/package CSS after Vite's styles so theme overrides take effect
	const headInsert = [themeLink, packageLinks, `<style id="user-specified-css"></style>`]
		.filter(Boolean)
		.join("\n\t");

	const parents = allowedFrameAncestors();
	const htmlAttrs = [
		scheme === "light" || scheme === "dark" ? ` data-scheme="${scheme}"` : "",
		parents.length ? ` data-bee-parents="${escapeAttr(parents.join(" "))}"` : "",
	].join("");

	return html
		.replace('<html lang="en">', `<html lang="en"${htmlAttrs}>`)
		.replace("</head>", `\t${headInsert}\n\t</head>`)
		.replace(/<!--thelounge-themecolor-->/g, themeColor)
		.replace("<!--thelounge-bodyclass-->", Config.values.public ? "public" : "")
		.replace(
			"<!--thelounge-transports-->",
			escapeAttr(JSON.stringify(Config.values.transports))
		);
}
