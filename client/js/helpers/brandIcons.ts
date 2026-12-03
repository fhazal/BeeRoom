// The few Lucide icons a brand nav item may name (config brand.nav[].icon): real Lucide
// path data (24x24 grid, drawn with stroke 2), so no icon package is needed. The server
// (BRAND_NAV_ICONS in html-config.ts) only lets these names through.
const brandIcons: Record<string, string[]> = {
	sparkles: ["M12 3l1.8 4.9L19 9.5l-5.2 1.6L12 16l-1.8-4.9L5 9.5l5.2-1.6z", "M19 15v4M17 17h4"],
	layers: ["m12 2 9 5-9 5-9-5 9-5z", "m3 12 9 5 9-5", "m3 17 9 5 9-5"],
	"columns-2": [
		"M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
		"M12 4v16",
	],
	activity: ["M22 12h-4l-3 9L9 3l-3 9H2"],
	radio: [
		"M4.9 19.1C1 15.2 1 8.8 4.9 4.9",
		"M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5",
		"M12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
		"M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5",
		"M19.1 4.9C23 8.8 23 15.1 19.1 19",
	],
	"book-open": [
		"M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z",
		"M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z",
	],
	"message-circle": ["M7.9 20A9 9 0 1 0 4 16.1L2 22Z"],
	download: ["M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m7 10 5 5 5-5", "M12 15V3"],
};

export default brandIcons;
