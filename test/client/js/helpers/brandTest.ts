// @vitest-environment jsdom
import {expect} from "vitest";
import {brandImg, brandName, splitBrandName} from "../../../../client/js/helpers/brand";

describe("brand", () => {
	afterEach(() => {
		delete document.documentElement.dataset.brand;
		delete document.documentElement.dataset.brandLogo;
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
});
