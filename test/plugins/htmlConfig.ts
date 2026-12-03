import fs from "fs";
import path from "path";
import {expect} from "vitest";
import Config, {ConfigType} from "../../server/config";
import {
	brandManifest,
	brandPushIcons,
	configuredBrand,
	configuredBrandSite,
	injectServerConfig,
} from "../../server/plugins/html-config";

describe("injectServerConfig scheme", () => {
	const html = '<html lang="en"><head></head><body></body></html>';
	let saved: string[];

	beforeEach(() => {
		saved = Config.values.frameAncestors;
		Config.values.frameAncestors = ["https://www.bajubesi.com.my", "javascript:alert(1)"];
	});

	afterEach(() => {
		Config.values.frameAncestors = saved;
	});

	it("writes a light/dark scheme and the allowed parents on <html>", () => {
		const out = injectServerConfig(html, "light");
		expect(out).to.contain(
			'<html lang="en" data-scheme="light" data-bee-parents="https://www.bajubesi.com.my">'
		);
	});

	it("ignores any other scheme value", () => {
		const out = injectServerConfig(html, '"><script>');
		expect(out).to.not.contain("data-scheme");
		expect(out).to.not.contain("<script>");
	});
});

describe("injectServerConfig brand", () => {
	const page = fs.readFileSync(path.join(__dirname, "..", "..", "client", "index.html"), "utf-8");
	let saved: ConfigType["brand"];

	beforeEach(() => {
		saved = Config.values.brand;
	});

	afterEach(() => {
		Config.values.brand = saved;
	});

	it("leaves the page as BeeRoom when no brand is set", () => {
		Config.values.brand = null;
		const out = injectServerConfig(page);
		expect(out).to.not.contain("data-brand");
		expect(out).to.contain("<title>BeeRoom</title>");
		expect(out).to.contain('href="favicon.ico"');
		expect(out).to.contain('src="img/logo-vertical-transparent-bg.svg"');
		expect(out).to.contain('color="#F5B800"');
		expect(out).to.contain("<p>BeeRoom requires");
		expect(out).to.not.contain("img/skinroom/");
	});

	it("puts the brand's name and logo in the page", () => {
		Config.values.brand = {name: "SkinRoom", logo: "skinroom", color: "#C4161C"};
		const out = injectServerConfig(page);
		expect(out).to.contain(' data-brand="SkinRoom" data-brand-logo="skinroom">');
		expect(out).to.contain("<title>SkinRoom</title>");
		expect(out).to.contain('<meta name="application-name" content="SkinRoom"');
		expect(out).to.contain("<p>SkinRoom requires");
		expect(out).to.contain('href="img/skinroom/favicon.ico"');
		expect(out).to.contain('data-other="img/skinroom/favicon-alerted.ico"');
		expect(out).to.contain('href="img/skinroom/icon-black-transparent-bg.svg" color="#C4161C"');
		expect(out).to.contain('href="img/skinroom/logo-grey-bg-180x180px.png"');
		expect(out).to.contain('content="img/skinroom/logo-grey-bg-152x152px.png"');
		expect(out).to.contain('src="img/skinroom/logo-vertical-transparent-bg-inverted.svg"');
		expect(out).to.not.match(/"img\/(?!skinroom\/)/);
		expect(out).to.not.contain("BeeRoom");
	});

	it("drops an unsafe logo folder or colour and escapes the name", () => {
		Config.values.brand = {name: 'A"<b>Room', logo: "../x", color: "red;"};
		const out = injectServerConfig(page);
		expect(out).to.contain('data-brand="A&quot;&lt;b>Room"');
		expect(out).to.not.contain("data-brand-logo");
		expect(out).to.contain('href="favicon.ico"');
		expect(out).to.contain('color="#F5B800"');
		expect(out).to.contain("<title>A&quot;&lt;b>Room</title>");
	});

	it("treats an empty name as no brand", () => {
		Config.values.brand = {name: "  ", logo: "skinroom"};
		expect(configuredBrand()).to.equal(null);
	});

	it("has no push icons without a brand, so the service worker keeps its own", () => {
		Config.values.brand = null;
		expect(brandPushIcons()).to.deep.equal({});
	});

	it("takes the push icons from the brand's logo folder", () => {
		Config.values.brand = {name: "SkinRoom", logo: "skinroom", color: ""};
		expect(brandPushIcons()).to.deep.equal({
			badge: "img/skinroom/icon-alerted-black-transparent-bg-72x72px.png",
			icon: "img/skinroom/icon-alerted-grey-bg-192x192px.png",
		});
	});

	it("brands the web app manifest", () => {
		const json = fs.readFileSync(
			path.join(__dirname, "..", "..", "client", "public", "thelounge.webmanifest"),
			"utf-8"
		);
		const out = JSON.parse(brandManifest(json, {name: "SkinRoom", logo: "skinroom"}));
		expect(out.name).to.equal("SkinRoom");
		expect(out.short_name).to.equal("SkinRoom");
		expect(out.icons.length).to.be.greaterThan(0);

		for (const icon of out.icons) {
			expect(icon.src.startsWith("img/skinroom/")).to.equal(true);
		}
	});
});

describe("brand site header", () => {
	const page = fs.readFileSync(path.join(__dirname, "..", "..", "client", "index.html"), "utf-8");
	let saved: ConfigType["brand"];

	beforeEach(() => {
		saved = Config.values.brand;
	});

	afterEach(() => {
		Config.values.brand = saved;
	});

	it("is off without nav: no attribute, brand as before", () => {
		Config.values.brand = {name: "SkinRoom", logo: "skinroom", home: "https://x.test/"};
		expect(configuredBrand()?.site).to.equal(null);
		expect(injectServerConfig(page)).to.not.contain("data-brand-site");
		Config.values.brand = {name: "SkinRoom", nav: []};
		expect(configuredBrand()?.site).to.equal(null);
	});

	it("writes the checked links on <html>", () => {
		Config.values.brand = {
			name: "BeeIRCd Chat",
			logo: "beeircd",
			home: "https://beeircd.org/",
			nav: [
				{label: "Docs", href: "https://beeircd.org/docs/"},
				{label: "Chat", current: true},
				{label: "Download", href: "https://beeircd.org/#get", accent: true},
			],
			note: "Runs on BeeRoom",
			footer: {text: "(c) Labs", links: [{label: "GitHub", href: "https://github.com/x/y"}]},
		};
		const out = injectServerConfig(page);
		const match = /data-brand-site="([^"]*)"/.exec(out);
		expect(match).to.not.equal(null);
		const site = JSON.parse((match as RegExpExecArray)[1].replace(/&quot;/g, '"'));
		expect(site.home).to.equal("https://beeircd.org/");
		expect(site.nav).to.deep.equal([
			{label: "Docs", href: "https://beeircd.org/docs/", current: false, accent: false},
			{label: "Chat", href: "", current: true, accent: false},
			{label: "Download", href: "https://beeircd.org/#get", current: false, accent: true},
		]);
		expect(site.note).to.equal("Runs on BeeRoom");
		expect(site.foot).to.deep.equal({
			text: "(c) Labs",
			links: [{label: "GitHub", href: "https://github.com/x/y"}],
		});
	});

	it("drops unsafe or incomplete links and escapes what it writes", () => {
		const site = configuredBrandSite({
			home: "javascript:alert(1)",
			nav: [
				{label: "Bad", href: "javascript:alert(1)"},
				{label: "Proto", href: "//evil.test/"},
				{label: "Quote", href: 'https://x.test/"><script>'},
				{label: "No link"},
				{label: "", href: "/x"},
				{label: "Path", href: "/docs/"},
				{label: "Anchor", href: "#get"},
				{label: "Here", current: true},
				"junk",
				null,
			],
			footer: {
				links: [
					{label: "Bad", href: "data:text/html,x"},
					{label: "Ok", href: "/ok"},
				],
			},
		});
		expect(site?.home).to.equal("");
		expect(site?.nav.map((n) => n.label)).to.deep.equal(["Path", "Anchor", "Here"]);
		expect(site?.foot.links).to.deep.equal([{label: "Ok", href: "/ok"}]);

		Config.values.brand = {name: "X", nav: [{label: 'A"<b>', href: "/a"}]};
		const out = injectServerConfig(page);
		expect(out).to.not.contain("<b>");
		expect(out).to.contain("&lt;b>");
	});

	it("keeps only known nav icons and the divider flag", () => {
		const site = configuredBrandSite({
			nav: [
				{label: "A", href: "/a", icon: "sparkles"},
				{label: "B", href: "/b", icon: "skull"},
				{label: "C", href: "/c", icon: 5},
				{label: "D", href: "/d", icon: "book-open", divider: true},
				{label: "E", href: "/e", divider: "yes"},
			],
		});
		expect(site?.nav.map((n) => n.icon)).to.deep.equal([
			"sparkles",
			undefined,
			undefined,
			"book-open",
			undefined,
		]);
		expect(site?.nav.map((n) => n.divider)).to.deep.equal([
			undefined,
			undefined,
			undefined,
			true,
			undefined,
		]);
	});

	it("is off when every link was dropped, and caps the list at 12", () => {
		expect(configuredBrandSite({nav: [{label: "x", href: "ftp://x"}]})).to.equal(null);
		expect(configuredBrandSite({nav: "nope"})).to.equal(null);
		const many = Array.from({length: 20}, (_, i) => ({label: "L" + i, href: "/" + i}));
		expect(configuredBrandSite({nav: many})?.nav.length).to.equal(12);
	});
});
