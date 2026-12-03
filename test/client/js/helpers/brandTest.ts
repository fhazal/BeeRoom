// @vitest-environment jsdom
import {expect} from "vitest";
import {
	brandImg,
	brandName,
	brandSite,
	firstChannel,
	splitBrandName,
} from "../../../../client/js/helpers/brand";

describe("brand", () => {
	afterEach(() => {
		delete document.documentElement.dataset.brand;
		delete document.documentElement.dataset.brandLogo;
		delete document.documentElement.dataset.brandSite;
	});

	it("splits a trailing Room off the name", () => {
		expect(splitBrandName("SkinRoom")).to.deep.equal(["Skin", "Room"]);
		expect(splitBrandName("BeeRoom")).to.deep.equal(["Bee", "Room"]);
	});

	it("keeps a name without a trailing Room whole", () => {
		expect(splitBrandName("Skinhead Chat")).to.deep.equal(["Skinhead Chat", ""]);
		expect(splitBrandName("Room")).to.deep.equal(["Room", ""]);
		expect(splitBrandName("Roomy")).to.deep.equal(["Roomy", ""]);
		expect(splitBrandName("")).to.deep.equal(["", ""]);
	});

	it("uses BeeRoom's images when no brand is set", () => {
		expect(brandName()).to.equal("");
		expect(brandImg("logo-transparent-bg.svg")).to.equal("img/logo-transparent-bg.svg");
	});

	it("reads the brand the server wrote on <html>", () => {
		document.documentElement.dataset.brand = "SkinRoom";
		document.documentElement.dataset.brandLogo = "skinroom";
		expect(brandName()).to.equal("SkinRoom");
		expect(brandImg("logo-transparent-bg.svg")).to.equal(
			"img/skinroom/logo-transparent-bg.svg"
		);
	});

	it("has no site header unless the server wrote one", () => {
		expect(brandSite()).to.equal(null);
		document.documentElement.dataset.brandSite = "not json";
		expect(brandSite()).to.equal(null);
		document.documentElement.dataset.brandSite = JSON.stringify({home: "/", nav: []});
		expect(brandSite()).to.equal(null);
	});

	it("reads the site header links the server wrote", () => {
		document.documentElement.dataset.brandSite = JSON.stringify({
			home: "https://beeircd.org/",
			nav: [
				{label: "Docs", href: "https://beeircd.org/docs/", current: false, accent: false},
				{label: "Chat", href: "", current: true, accent: false},
				{label: "", href: "/x"},
				{label: "Download", href: "#get", accent: true},
			],
			note: "Runs on BeeRoom",
			foot: {
				text: "\u00A9 Labs",
				links: [{label: "GitHub", href: "https://x.test/"}, {label: "bad"}],
			},
		});
		const site = brandSite();
		expect(site?.home).to.equal("https://beeircd.org/");
		expect(site?.nav.map((n) => [n.label, n.current, n.accent])).to.deep.equal([
			["Docs", false, false],
			["Chat", true, false],
			["Download", false, true],
		]);
		expect(site?.note).to.equal("Runs on BeeRoom");
		expect(site?.foot).to.deep.equal({
			text: "\u00A9 Labs",
			links: [{label: "GitHub", href: "https://x.test/"}],
		});
	});

	it("reads nav icons and dividers, and leaves them empty when absent", () => {
		document.documentElement.dataset.brandSite = JSON.stringify({
			nav: [
				{label: "Docs", href: "/docs/", icon: "book-open", divider: true},
				{label: "Chat", href: "", current: true},
			],
		});
		const site = brandSite();
		expect(site?.nav.map((n) => [n.icon, n.divider])).to.deep.equal([
			["book-open", true],
			["", false],
		]);
	});

	it("takes the room name for the heading from the join list", () => {
		expect(firstChannel("#beeircd")).to.equal("#beeircd");
		expect(firstChannel("#a, #b")).to.equal("#a");
		expect(firstChannel("&local")).to.equal("&local");
		expect(firstChannel("")).to.equal("");
		expect(firstChannel(undefined)).to.equal("");
		expect(firstChannel("nochannel")).to.equal("");
	});
});
