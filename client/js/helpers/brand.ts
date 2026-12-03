// BeeRoom: a server's own name and logo (config brand). The server writes them on
// <html> as data-brand and data-brand-logo; without them everything stays BeeRoom.

// "SkinRoom" -> ["Skin", "Room"]: the sidebar shows the "Room" part in the accent
// colour. A name without a trailing "Room" stays whole.
export const splitBrandName = (name: string): [string, string] => {
	const match = /^(.+?)(Room)$/.exec(name);
	return match ? [match[1], match[2]] : [name, ""];
};

export const brandName = (): string => document.documentElement.dataset.brand || "";

// An image under img/, taken from the brand's logo folder when one is set.
export const brandImg = (file: string): string => {
	const logo = document.documentElement.dataset.brandLogo;
	return logo ? `img/${logo}/${file}` : `img/${file}`;
};

// The site header some brands show above the chat (config brand.home / brand.nav). The
// server checks the links and writes them on <html> as data-brand-site (JSON); without
// it there is no header and everything stays as it was.
export type BrandSiteItem = {
	label: string;
	href: string;
	current: boolean;
	accent: boolean;
	icon: string;
	divider: boolean;
};
export type BrandSiteLink = {label: string; href: string};
export type BrandSite = {
	home: string;
	nav: BrandSiteItem[];
	note: string;
	foot: {text: string; links: BrandSiteLink[]};
};

export const brandSite = (): BrandSite | null => {
	const raw = document.documentElement.dataset.brandSite;

	if (!raw) {
		return null;
	}

	try {
		const parsed = JSON.parse(raw) as {
			home?: unknown;
			nav?: unknown;
			note?: unknown;
			foot?: {text?: unknown; links?: unknown};
		};

		if (!parsed || !Array.isArray(parsed.nav)) {
			return null;
		}

		const nav = (parsed.nav as Record<string, unknown>[])
			.filter((item) => item && typeof item.label === "string" && item.label)
			.map((item) => ({
				label: item.label as string,
				href: typeof item.href === "string" ? item.href : "",
				current: item.current === true,
				accent: item.accent === true,
				icon: typeof item.icon === "string" ? item.icon : "",
				divider: item.divider === true,
			}));

		const links = (Array.isArray(parsed.foot?.links) ? parsed.foot?.links : []) as Record<
			string,
			unknown
		>[];

		return nav.length
			? {
					home: typeof parsed.home === "string" ? parsed.home : "",
					nav,
					note: typeof parsed.note === "string" ? parsed.note : "",
					foot: {
						text: typeof parsed.foot?.text === "string" ? parsed.foot.text : "",
						links: links
							.filter(
								(l) =>
									l &&
									typeof l.label === "string" &&
									typeof l.href === "string" &&
									l.label &&
									l.href
							)
							.map((l) => ({label: l.label as string, href: l.href as string})),
					},
			  }
			: null;
	} catch (e) {
		return null;
	}
};

// "#beeircd" for the heading of the site-style Connect page: the first channel of the
// join list (that is the fixed room on a locked server).
export const firstChannel = (join?: string): string =>
	(join || "").split(/[\s,]+/).find((c) => /^[#&]/.test(c)) || "";
