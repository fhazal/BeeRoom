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
