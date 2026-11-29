// @vitest-environment jsdom
import {expect} from "vitest";
import {isAllowedParent, setScheme} from "../../../client/js/bee-scheme";

describe("bee-scheme", () => {
	const parents = "https://www.bajubesi.com.my https://staging.bajubesi.com.my";

	it("accepts only the listed parent origins", () => {
		expect(isAllowedParent("https://www.bajubesi.com.my", parents)).to.equal(true);
		expect(isAllowedParent("https://staging.bajubesi.com.my", parents)).to.equal(true);
		expect(isAllowedParent("https://evil.example", parents)).to.equal(false);
		expect(isAllowedParent("https://www.bajubesi.com.my.evil.example", parents)).to.equal(
			false
		);
		expect(isAllowedParent("https://www.bajubesi.com.my", "")).to.equal(false);
	});

	it("sets only light or dark", () => {
		setScheme("light");
		expect(document.documentElement.dataset.scheme).to.equal("light");
		setScheme("purple");
		expect(document.documentElement.dataset.scheme).to.equal("light");
		setScheme("dark");
		expect(document.documentElement.dataset.scheme).to.equal("dark");
	});
});
