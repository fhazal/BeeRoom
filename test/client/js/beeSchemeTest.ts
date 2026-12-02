// @vitest-environment jsdom
import {expect} from "vitest";
import {composeInto, isAllowedParent, setScheme} from "../../../client/js/bee-scheme";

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

	it("puts a shared link into the message box only while joined", () => {
		expect(composeInto("https://www.bajubesi.com.my/x/")).to.equal(false);

		const input = document.createElement("textarea");
		input.id = "input";
		document.body.appendChild(input);
		let typed = 0;
		input.addEventListener("input", () => typed++);

		expect(composeInto("  https://www.bajubesi.com.my/x/\n")).to.equal(true);
		expect(input.value).to.equal("https://www.bajubesi.com.my/x/");
		input.value = "tengok ni ";
		expect(composeInto("https://www.bajubesi.com.my/y/")).to.equal(true);
		expect(input.value).to.equal("tengok ni https://www.bajubesi.com.my/y/");
		expect(composeInto(42)).to.equal(false);
		expect(composeInto("   ")).to.equal(false);
		expect(typed).to.equal(2);
		input.remove();
	});
});
