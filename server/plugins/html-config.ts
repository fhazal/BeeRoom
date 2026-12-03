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

export type BrandSite = {
	home: string;
	nav: {
		label: string;
		href: string;
		current: boolean;
		accent: boolean;
		icon?: string;
		divider?: boolean;
	}[];
	note: string;
	foot: {text: string; links: {label: string; href: string}[]};
};

const shortText = (text: unknown, max: number): string =>
	typeof text === "string" ? text.trim().slice(0, max) : "";

// A link target that is safe to write into an attribute: http(s), a path or a #anchor.
const safeHref = (href: unknown): string =>
	typeof href === "string" && /^(https?:\/\/|\/(?!\/)|#)[^\s"'<>\\]*$/i.test(href.trim())
		? href.trim()
		: "";

// The Lucide icons a nav item may name (drawn by BeeSiteHeader.vue); anything else is dropped.
export const BRAND_NAV_ICONS = [
	"sparkles",
	"layers",
	"columns-2",
	"activity",
	"radio",
	"book-open",
	"message-circle",
	"download",
];

// The site header some brands show above the chat (config brand.home and brand.nav): the
// logo's link and the list of links. Items with an unsafe or missing link are dropped,
// except the one marked current ("you are here"), which needs none. null = no header.
export function configuredBrandSite(brand: {
	home?: unknown;
	nav?: unknown;
	note?: unknown;
	footer?: unknown;
}): BrandSite | null {
	if (!Array.isArray(brand.nav)) {
		return null;
	}

	const nav: BrandSite["nav"] = [];

	for (const item of brand.nav.slice(0, 12) as Record<string, unknown>[]) {
		const label = shortText(item?.label, 40);
		const href = safeHref(item?.href);
		const current = item?.current === true;

		if (label && (href || current)) {
			const entry: BrandSite["nav"][number] = {
				label,
				href,
				current,
				accent: item.accent === true,
			};

			if (typeof item.icon === "string" && BRAND_NAV_ICONS.includes(item.icon)) {
				entry.icon = item.icon;
			}

			if (item.divider === true) {
				entry.divider = true;
			}

			nav.push(entry);
		}
	}

	if (!nav.length) {
		return null;
	}

	// Small footer of the Connect page: a line of text and a few links
	const footer = (brand.footer || {}) as {text?: unknown; links?: unknown};
	const links = (Array.isArray(footer.links) ? footer.links : [])
		.slice(0, 8)
		.map((link: {label?: unknown; href?: unknown}) => ({
			label: shortText(link?.label, 40),
			href: safeHref(link?.href),
		}))
		.filter((link) => link.label && link.href);

	return {
		home: safeHref(brand.home),
		nav,
		note: shortText(brand.note, 200),
		foot: {text: shortText(footer.text, 100), links},
	};
}

// The deployment's own name and logo (config brand), or null for BeeRoom. The
// logo folder and colour are checked so they can go into paths and attributes.
export function configuredBrand(): {
	name: string;
	logo: string;
	color: string;
	site: BrandSite | null;
} | null {
	const brand = Config.values.brand;

	if (!brand || typeof brand.name !== "string" || !brand.name.trim()) {
		return null;
	}

	const logo =
		typeof brand.logo === "string" && /^[a-z0-9-]+$/.test(brand.logo) ? brand.logo : "";
	const color =
		typeof brand.color === "string" && /^#[0-9a-f]{3,8}$/i.test(brand.color) ? brand.color : "";
	return {name: brand.name.trim(), logo, color, site: configuredBrandSite(brand)};
}

// The push notification icons from the brand's logo folder; empty for BeeRoom, so
// the service worker keeps its own icons.
export function brandPushIcons(): {badge?: string; icon?: string} {
	const brand = configuredBrand();

	if (!brand || !brand.logo) {
		return {};
	}

	return {
		badge: `img/${brand.logo}/icon-alerted-black-transparent-bg-72x72px.png`,
		icon: `img/${brand.logo}/icon-alerted-grey-bg-192x192px.png`,
	};
}

// index.html with the brand's name and logo in place of BeeRoom's.
function applyBrand(html: string, brand: {name: string; logo: string; color: string}): string {
	const name = escapeAttr(brand.name);
	let out = html
		.replace("<title>BeeRoom</title>", `<title>${name}</title>`)
		.replace(
			'<meta name="application-name" content="BeeRoom"',
			`<meta name="application-name" content="${name}"`
		)
		.replace("<p>BeeRoom requires", `<p>${name} requires`);

	if (brand.logo) {
		out = out
			.replace(/(href|src|content|data-other)="img\//g, `$1="img/${brand.logo}/`)
			.replace('href="favicon.ico"', `href="img/${brand.logo}/favicon.ico"`);
	}

	if (brand.color) {
		out = out.replace('color="#F5B800"', `color="${brand.color}"`);
	}

	return out;
}

// The web app manifest with the brand's name and icons (only used when brand is set).
export function brandManifest(json: string, brand: {name: string; logo: string}): string {
	const manifest = JSON.parse(json) as {
		name: string;
		short_name: string;
		icons?: {src: string}[];
	};
	manifest.name = brand.name;
	manifest.short_name = brand.name;

	if (brand.logo) {
		for (const icon of manifest.icons || []) {
			icon.src = icon.src.replace(/^img\//, `img/${brand.logo}/`);
		}
	}

	return JSON.stringify(manifest, null, "\t");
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
	const brand = configuredBrand();
	const htmlAttrs = [
		scheme === "light" || scheme === "dark" ? ` data-scheme="${scheme}"` : "",
		parents.length ? ` data-bee-parents="${escapeAttr(parents.join(" "))}"` : "",
		brand ? ` data-brand="${escapeAttr(brand.name)}"` : "",
		brand?.logo ? ` data-brand-logo="${brand.logo}"` : "",
		brand?.site ? ` data-brand-site="${escapeAttr(JSON.stringify(brand.site))}"` : "",
	].join("");

	return (brand ? applyBrand(html, brand) : html)
		.replace('<html lang="en">', `<html lang="en"${htmlAttrs}>`)
		.replace("</head>", `\t${headInsert}\n\t</head>`)
		.replace(/<!--thelounge-themecolor-->/g, themeColor)
		.replace("<!--thelounge-bodyclass-->", Config.values.public ? "public" : "")
		.replace(
			"<!--thelounge-transports-->",
			escapeAttr(JSON.stringify(Config.values.transports))
		);
}
